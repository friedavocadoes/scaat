"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ImagePlus,
  Loader2,
  SendHorizontal,
  Smile,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { MediaTray, type TrayTab } from "@/components/chat/media-tray";
import { uploadCompressedImage } from "@/lib/chat-api";
import { getImageAspectRatio } from "@/lib/media";
import { senderDisplayName, messagePreview } from "@/lib/chat-utils";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Composer() {
  const {
    activeConversation,
    send,
    replyTo,
    setReplyTo,
    replyFocusToken,
    notifyTyping,
    me,
    supabase,
  } = useChat();
  const [text, setText] = React.useState("");
  const [tray, setTray] = React.useState<TrayTab | null>(null);
  const [sending, setSending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const locked = !activeConversation?.roomKey;

  React.useEffect(() => {
    if (replyFocusToken > 0) textareaRef.current?.focus();
  }, [replyFocusToken]);

  React.useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }, [text]);

  const insertEmoji = (emoji: string) => {
    const element = textareaRef.current;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      element?.focus();
      const position = start + emoji.length;
      element?.setSelectionRange(position, position);
    });
  };

  const sendText = async () => {
    const value = text.trim();
    if (!value || sending || locked) return;
    setSending(true);
    const ok = await send({
      type: "text",
      payload: { text: value },
      replyToId: replyTo?.id ?? null,
    });
    setSending(false);
    if (ok) {
      setText("");
      setTray(null);
    }
  };

  const sendMedia = async (type: "gif" | "sticker", item: MediaItem) => {
    if (sending || locked) return;
    setSending(true);
    const ok = await send({
      type,
      payload: {
        mediaUrl: item.url,
        mediaAspectRatio: item.width / item.height || 1,
      },
      replyToId: replyTo?.id ?? null,
    });
    setSending(false);
    if (ok) setTray(null);
  };

  const handleImage = async (file: File) => {
    if (!activeConversation || uploading || locked) return;
    setUploading(true);
    try {
      const aspect = await getImageAspectRatio(file);
      const path = `${me.id}/${activeConversation.id}/${crypto.randomUUID()}.webp`;
      const url = await uploadCompressedImage(
        supabase,
        "chat-media",
        path,
        file,
      );
      await send({
        type: "image",
        payload: { mediaUrl: url, mediaAspectRatio: aspect },
        replyToId: replyTo?.id ?? null,
      });
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Could not upload that image.",
      );
    } finally {
      setUploading(false);
    }
  };

  const canSend = text.trim().length > 0 && !sending && !locked;

  return (
    <div className="border-t border-border bg-black/85 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl sm:px-3 sm:pb-3">
      {replyTo && activeConversation ? (
        <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 rounded-lg border-l-2 border-[#3797F0] bg-white/[0.035] px-2.5 py-1.5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold text-[#7CC0FF]">
              Replying to{" "}
              {(() => {
                const member = activeConversation.members.find(
                  (m) => m.user_id === replyTo.sender_id,
                );
                if (member?.nickname) return member.nickname;
                if (member?.profile?.username) return `@${member.profile.username}`;
                return senderDisplayName(activeConversation, replyTo.sender_id);
              })()}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {messagePreview(replyTo)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="rounded-full p-1 text-muted-foreground hover:bg-white/5 hover:text-foreground"
            aria-label="Cancel reply"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {tray ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl overflow-hidden px-0.5 pb-2"
          >
            <MediaTray
              tab={tray}
              onTabChange={setTray}
              onEmoji={insertEmoji}
              onGif={(item) => void sendMedia("gif", item)}
              onSticker={(item) => void sendMedia("sticker", item)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mx-auto flex max-w-3xl items-end gap-1 rounded-[26px] border border-border bg-[#121215] px-1.5 py-1.5 transition-colors focus-within:border-white/15">
        <button
          type="button"
          onClick={() =>
            setTray((current) => (current === "emoji" ? null : "emoji"))
          }
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground",
            tray === "emoji" && "bg-white/[0.06] text-foreground",
          )}
          aria-label="Emoji"
        >
          <Smile className="size-5" />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            notifyTyping();
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void sendText();
            }
          }}
          placeholder={
            locked ? "Encryption key unavailable on this device" : "Message…"
          }
          disabled={locked}
          className="max-h-[120px] min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
          aria-label="Message"
        />

        {uploading ? (
          <span className="flex size-9 shrink-0 items-center justify-center text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
          </span>
        ) : null}

        {canSend ? (
          <button
            type="button"
            onClick={() => void sendText()}
            disabled={sending}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3797F0] to-[#7C3AED] text-white transition-transform hover:scale-105 disabled:opacity-60"
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <SendHorizontal className="size-4" />
            )}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() =>
                setTray((current) => (current === "gif" ? null : "gif"))
              }
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tracking-wide text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground",
                tray === "gif" && "bg-white/[0.06] text-foreground",
              )}
              aria-label="GIFs and stickers"
            >
              GIF
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || locked}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50"
              aria-label="Send a photo"
            >
              <ImagePlus className="size-5" />
            </button>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleImage(file);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
