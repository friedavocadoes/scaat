"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Flame,
  ImagePlus,
  Loader2,
  SendHorizontal,
  Smile,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useChat } from "@/components/chat/chat-provider";
import { MediaTray, type TrayTab } from "@/components/chat/media-tray";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { uploadCompressedImage } from "@/lib/chat-api";
import { getImageAspectRatio } from "@/lib/media";
import { haptics } from "@/lib/haptics";
import { isIosWebkit } from "@/lib/platform";
import { PASTE_IMAGE_EVENT } from "@/lib/paste";
import {
  clearMediaPickerPending,
  isMediaPickerPending,
  markMediaPickerPending,
} from "@/lib/secretive";
import { messagePreview, senderDisplayName } from "@/lib/chat-utils";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/lib/use-media-query";

type PendingImage = { file: File; url: string };
type PendingPhoto = { file: File; url: string };

function readEditorText(editor: HTMLDivElement | null) {
  return (editor?.innerText ?? "")
    .replace(/\u200B/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\n$/, "");
}

async function fileFromImageSrc(src: string): Promise<File | null> {
  if (!src.startsWith("data:") && !src.startsWith("blob:")) return null;
  try {
    const response = await fetch(src);
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    const extension = blob.type.split("/")[1] || "png";
    return new File([blob], `ios-sticker.${extension}`, { type: blob.type });
  } catch {
    return null;
  }
}

export function Composer({
  keyboardOpen = false,
}: {
  keyboardOpen?: boolean;
}) {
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
  const isMobile = useMediaQuery("(max-width: 767px)");
  const locked = !activeConversation?.roomKey;

  const [hasText, setHasText] = React.useState(false);
  const [tray, setTray] = React.useState<TrayTab | null>(null);
  const [sending, setSending] = React.useState(false);
  const [pendingImage, setPendingImage] =
    React.useState<PendingImage | null>(null);
  const [pendingPhoto, setPendingPhoto] = React.useState<PendingPhoto | null>(
    null,
  );
  const [viewOnce, setViewOnce] = React.useState(false);
  const [hd, setHd] = React.useState(false);
  const [caption, setCaption] = React.useState("");

  const editorRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const pendingUrlRef = React.useRef<string | null>(null);
  const sendingRef = React.useRef(false);
  const sendingStickerRef = React.useRef(false);
  const aliveRef = React.useRef(true);

  const focusEditor = React.useCallback(() => {
    editorRef.current?.focus({ preventScroll: true });
  }, []);

  /**
   * React attaches touchstart passively, so preventDefault() there is ignored
   * by Safari. A native non-passive listener on the persistent send-slot
   * wrapper is the only reliable way to stop the send button from blurring the
   * composer (and closing the keyboard), even if the button swaps to a spinner.
   */
  const attachSendGuards = React.useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const block = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-send-guard]")) event.preventDefault();
    };
    element.addEventListener("touchstart", block, { passive: false });
    element.addEventListener("touchend", block, { passive: false });
  }, []);

  const resizeEditor = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.style.height = "0px";
    editor.style.height = `${Math.min(editor.scrollHeight, 120)}px`;
  }, []);

  /**
   * Clears the editor without letting iOS drop the keyboard. Keeping an
   * invisible caret anchor (ZWSP) means the editable is never truly empty,
   * and the caret is placed after it immediately.
   */
  const clearEditor = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus({ preventScroll: true });
    editor.textContent = "\u200B";
    const selection = window.getSelection();
    const anchor = editor.firstChild;
    if (selection && anchor) {
      const range = document.createRange();
      range.setStart(anchor, 1);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    setHasText(false);
    resizeEditor();
    editor.focus({ preventScroll: true });
  }, [resizeEditor]);

  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (replyFocusToken > 0) focusEditor();
  }, [replyFocusToken, focusEditor]);

  // Reduce iOS autofill / form-assistant noise on the editable.
  React.useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setAttribute("autocomplete", "off");
    editor.setAttribute("autocorrect", "off");
    editor.setAttribute("data-form-type", "other");
    editor.setAttribute("aria-autocomplete", "none");
  }, []);

  const syncHasText = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const text = (editor.textContent ?? "").replace(/\u200B/g, "");
    setHasText(text.length > 0 || editor.querySelector("img") !== null);
  }, []);

  const normalizeEmptyEditor = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.querySelector("img")) return;
    const text = (editor.textContent ?? "").replace(/\u200B/g, "");
    if (text.length > 0) return;
    if (editor.innerHTML === "\u200B") return;
    editor.innerHTML = "\u200B";
    const selection = window.getSelection();
    const anchor = editor.firstChild;
    if (selection && anchor) {
      const range = document.createRange();
      range.setStart(anchor, 1);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }, []);

  const insertPlainText = React.useCallback(
    (text: string) => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus({ preventScroll: true });
      const selection = window.getSelection();
      if (
        !selection ||
        selection.rangeCount === 0 ||
        !editor.contains(selection.anchorNode)
      ) {
        editor.append(document.createTextNode(text));
      } else {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(text);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      syncHasText();
      resizeEditor();
    },
    [resizeEditor, syncHasText],
  );

  const discardPendingImage = React.useCallback(() => {
    haptics.light();
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    pendingUrlRef.current = null;
    setPendingImage(null);
  }, []);

  const stageImage = React.useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return;
      haptics.light();
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
      const url = URL.createObjectURL(file);
      pendingUrlRef.current = url;
      setPendingImage({ file, url });
      focusEditor();
    },
    [focusEditor],
  );

  const openPhotoPreview = React.useCallback(
    (file: File) => {
      clearMediaPickerPending();
      setPendingPhoto({ file, url: URL.createObjectURL(file) });
      setViewOnce(false);
      setHd(false);
      setCaption("");
      setTray(null);
    },
    [],
  );

  const closePhotoPreview = React.useCallback(() => {
    setPendingPhoto(null);
  }, []);

  React.useEffect(() => {
    return () => {
      if (pendingPhoto) URL.revokeObjectURL(pendingPhoto.url);
    };
  }, [pendingPhoto]);

  const triggerPicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    haptics.light();
    markMediaPickerPending();
    input.click();
  };

  // Returning from the OS camera/gallery: clear the SecretiveGuard grace flag
  // after a short delay so the app doesn't stay "protected" forever.
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onFocus = () => {
      if (!isMediaPickerPending()) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => clearMediaPickerPending(), 800);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  React.useEffect(() => {
    const inputs = [cameraInputRef.current, fileInputRef.current].filter(
      (input): input is HTMLInputElement => Boolean(input),
    );
    const onCancel = () => clearMediaPickerPending();
    inputs.forEach((input) => input.addEventListener("cancel", onCancel));
    return () => {
      inputs.forEach((input) => input.removeEventListener("cancel", onCancel));
    };
  }, []);

  const sendPhoto = React.useCallback(async () => {
    if (!pendingPhoto || !activeConversation || sendingRef.current) return;
    focusEditor();
    haptics.light();
    sendingRef.current = true;
    setSending(true);
    const file = pendingPhoto.file;
    const path = `${me.id}/${activeConversation.id}/${crypto.randomUUID()}.webp`;
    try {
      const aspect = await getImageAspectRatio(file);
      const url = await uploadCompressedImage(
        supabase,
        "chat-media",
        path,
        file,
        {
          maxSizeMB: hd ? 0.7 : 0.3,
          maxWidthOrHeight: hd ? 2048 : 1600,
          initialQuality: hd ? 0.88 : 0.82,
        },
      );
      if (!aliveRef.current) return;
      await send({
        type: "image",
        payload: {
          mediaUrl: url,
          mediaAspectRatio: aspect,
          ...(viewOnce ? {} : { text: caption.trim() || undefined }),
        },
        replyToId: replyTo?.id ?? null,
        isViewOnce: viewOnce,
        storagePath: path,
      });
      closePhotoPreview();
    } catch (cause) {
      haptics.error();
      toast.error(
        cause instanceof Error ? cause.message : "Could not send the photo.",
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
      focusEditor();
    }
  }, [
    activeConversation,
    hd,
    viewOnce,
    caption,
    replyTo,
    pendingPhoto,
    closePhotoPreview,
    focusEditor,
    me.id,
    send,
    supabase,
  ]);

  const sendStickerFile = React.useCallback(
    async (file: File) => {
      if (!activeConversation || sendingStickerRef.current) return;
      if (!file.type.startsWith("image/")) return;
      sendingStickerRef.current = true;
      focusEditor();
      haptics.light();
      const conversationId = activeConversation.id;
      try {
        const aspect = await getImageAspectRatio(file);
        const path = `${me.id}/${conversationId}/sticker-${crypto.randomUUID()}.webp`;
        const url = await uploadCompressedImage(
          supabase,
          "chat-media",
          path,
          file,
          { maxSizeMB: 0.15, maxWidthOrHeight: 512 },
        );
        if (!aliveRef.current) return;
        await send({
          type: "sticker",
          payload: { mediaUrl: url, mediaAspectRatio: aspect },
          replyToId: replyTo?.id ?? null,
        });
      } catch (cause) {
        toast.error(
          cause instanceof Error
            ? cause.message
            : "Could not send that sticker.",
        );
      } finally {
        sendingStickerRef.current = false;
        focusEditor();
      }
    },
    [activeConversation, focusEditor, me.id, supabase, send, replyTo],
  );

  React.useEffect(() => {
    const handler = (event: Event) => {
      if (locked) return;
      const file = (event as CustomEvent<File>).detail;
      if (!file) return;
      if (isIosWebkit()) void sendStickerFile(file);
      else stageImage(file);
    };
    window.addEventListener(PASTE_IMAGE_EVENT, handler);
    return () => window.removeEventListener(PASTE_IMAGE_EVENT, handler);
  }, [sendStickerFile, stageImage, locked]);

  const handleSend = React.useCallback(async () => {
    if (sendingRef.current || !activeConversation) return;
    // Synchronous focus, inside the tap/click stack, keeps the mobile keyboard.
    focusEditor();
    haptics.light();

    const text = readEditorText(editorRef.current).trim();
    const image = pendingImage;
    if (!text && !image) return;

    sendingRef.current = true;
    setSending(true);

    // Optimistic clear: never disable the editor while sending.
    clearEditor();
    if (image) {
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
      pendingUrlRef.current = null;
      setPendingImage(null);
    }

    let ok = false;
    try {
      if (image) {
        const aspect = await getImageAspectRatio(image.file);
        const path = `${me.id}/${activeConversation.id}/${crypto.randomUUID()}.webp`;
        const url = await uploadCompressedImage(
          supabase,
          "chat-media",
          path,
          image.file,
          { maxSizeMB: 0.4, maxWidthOrHeight: 1600 },
        );
        if (!aliveRef.current) return;
        ok = await send({
          type: "image",
          payload: {
            mediaUrl: url,
            mediaAspectRatio: aspect,
            text: text || undefined,
          },
          replyToId: replyTo?.id ?? null,
        });
      } else {
        ok = await send({
          type: "text",
          payload: { text },
          replyToId: replyTo?.id ?? null,
        });
      }
      if (ok) setTray(null);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Message failed to send.",
      );
    } finally {
      if (!ok && aliveRef.current) {
        haptics.error();
        if (text) insertPlainText(text);
        if (image) stageImage(image.file);
      }
      sendingRef.current = false;
      setSending(false);
      focusEditor();
    }
  }, [
    activeConversation,
    clearEditor,
    focusEditor,
    insertPlainText,
    me.id,
    pendingImage,
    replyTo,
    send,
    stageImage,
    supabase,
  ]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    if (isMobile) return;
    event.preventDefault();
    void handleSend();
  };

  const handleInput = () => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.querySelector("img")) {
      const images = Array.from(editor.querySelectorAll("img"));
      const sources = images.map((image) => image.getAttribute("src") ?? "");
      images.forEach((image) => image.remove());
      resizeEditor();
      focusEditor();
      sources.forEach((src) => {
        void (async () => {
          const file = await fileFromImageSrc(src);
          if (file) await sendStickerFile(file);
        })();
      });
    }
    normalizeEmptyEditor();
    syncHasText();
    resizeEditor();
    if (readEditorText(editor).trim()) notifyTyping();
  };

  const handleBeforeInput = (event: React.FormEvent<HTMLDivElement>) => {
    const native = event.nativeEvent as InputEvent;
    const files = Array.from(native.dataTransfer?.files ?? []);
    const image = files.find((file) => file.type.startsWith("image/"));
    if (!image) return;
    event.preventDefault();
    if (isIosWebkit()) void sendStickerFile(image);
    else stageImage(image);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith("image/"));
    const clipboardFiles = Array.from(event.clipboardData?.files ?? []);
    const imageFile =
      imageItem?.getAsFile() ??
      clipboardFiles.find((file) => file.type.startsWith("image/"));
    if (imageFile) {
      event.preventDefault();
      event.stopPropagation();
      if (isIosWebkit()) void sendStickerFile(imageFile);
      else stageImage(imageFile);
      return;
    }
    const text = event.clipboardData?.getData("text/plain");
    if (text) {
      event.preventDefault();
      event.stopPropagation();
      insertPlainText(text);
      return;
    }
    const html = event.clipboardData?.getData("text/html");
    if (html) {
      event.preventDefault();
      event.stopPropagation();
      const fallback =
        new DOMParser().parseFromString(html, "text/html").body.textContent ??
        "";
      if (fallback) insertPlainText(fallback);
    }
  };

  const insertEmoji = (emoji: string) => {
    haptics.selection();
    insertPlainText(emoji);
    focusEditor();
  };

  const sendMedia = async (type: "gif" | "sticker", item: MediaItem) => {
    if (!activeConversation || locked) return;
    focusEditor();
    haptics.light();
    const ok = await send({
      type,
      payload: {
        mediaUrl: item.url,
        mediaAspectRatio: item.width / item.height || 1,
      },
      replyToId: replyTo?.id ?? null,
    });
    if (ok) setTray(null);
  };

  const canSend = (hasText || Boolean(pendingImage)) && !locked;
  const attachmentLabel =
    pendingImage?.file.type.split("/")[1]?.toUpperCase() ?? "IMAGE";

  return (
    <div
      className={cn(
        "shrink-0 border-t border-border bg-black/85 backdrop-blur-xl",
        keyboardOpen
          ? "px-2.5 py-1.5"
          : "px-2.5 pt-1.5 pb-[max(8px,calc(env(safe-area-inset-bottom)-12px))]",
      )}
    >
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
            onClick={() => {
              haptics.light();
              setReplyTo(null);
            }}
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

      {pendingImage ? (
        <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2.5 rounded-xl border border-border bg-white/[0.03] p-2">
          <div className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingImage.url}
              alt="Pasted attachment"
              className="size-12 rounded-lg object-cover"
            />
            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 py-px text-[8px] font-semibold text-white">
              {attachmentLabel}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium">
              {pendingImage.file.name || "Pasted image"}
            </p>
            <p className="text-[10px] text-muted-foreground">
              {attachmentLabel} · {(pendingImage.file.size / 1024).toFixed(0)} KB
              · press send
            </p>
          </div>
          <button
            type="button"
            onClick={discardPendingImage}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            aria-label="Discard attachment"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="mx-auto flex min-h-10 max-w-3xl items-end gap-1 rounded-[26px] border border-border bg-[#121215] px-1 py-1 transition-colors focus-within:border-white/15 sm:px-1.5 sm:py-1.5">
        <button
          type="button"
          onClick={() => triggerPicker(cameraInputRef.current)}
          disabled={locked}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50 sm:size-9"
          aria-label="Open camera"
        >
          <Camera className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptics.light();
            setTray((current) => (current === "emoji" ? null : "emoji"));
          }}
          disabled={locked}
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50 sm:size-9",
            tray === "emoji" && "bg-white/[0.06] text-foreground",
          )}
          aria-label="Emoji"
        >
          <Smile className="size-5" />
        </button>

        <div className="relative min-w-0 flex-1">
          <div
            ref={editorRef}
            contentEditable={!locked}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Message"
            data-scaat-composer
            inputMode="text"
            autoCapitalize="sentences"
            spellCheck={false}
            enterKeyHint="send"
            onInput={handleInput}
            onBeforeInput={handleBeforeInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            className={cn(
              "composer-editor max-h-[120px] min-h-8 w-full touch-manipulation overflow-y-auto whitespace-pre-wrap break-words bg-transparent px-1 py-1.5 text-base leading-relaxed text-foreground outline-none scrollbar-none sm:min-h-9 sm:py-2 sm:text-[15px]",
              locked && "cursor-not-allowed opacity-60",
            )}
          />
          {!hasText ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 flex select-none items-center truncate px-1 text-base text-zinc-500 sm:text-[15px]"
            >
              {locked
                ? "Encryption key unavailable on this device"
                : "Message…"}
            </span>
          ) : null}
        </div>

        <div
          ref={attachSendGuards}
          className="flex shrink-0 items-center gap-1"
        >
          {sending || canSend ? (
            <button
              type="button"
              data-send-guard
              tabIndex={-1}
              onPointerDown={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              onMouseDown={(event) => event.preventDefault()}
              onTouchStart={(event) => event.preventDefault()}
              onClick={() => void handleSend()}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3797F0] to-[#7C3AED] text-white transition-transform hover:scale-105"
              aria-label="Send message"
              aria-busy={sending}
            >
              {sending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <SendHorizontal className="size-[18px]" />
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  haptics.light();
                  setTray((current) => (current === "gif" ? null : "gif"));
                }}
                disabled={locked}
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tracking-wide text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50 sm:size-9",
                  tray === "gif" && "bg-white/[0.06] text-foreground",
                )}
                aria-label="GIFs and stickers"
              >
                GIF
              </button>
              <button
                type="button"
                onClick={() => triggerPicker(fileInputRef.current)}
                disabled={locked}
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50 sm:size-9"
                aria-label="Send a photo"
              >
                <ImagePlus className="size-5" />
              </button>
            </>
          )}
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          tabIndex={-1}
          aria-hidden
          className="hidden"
          onChange={(event) => {
            clearMediaPickerPending();
            const file = event.target.files?.[0];
            if (file) openPhotoPreview(file);
            event.target.value = "";
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          tabIndex={-1}
          aria-hidden
          className="hidden"
          onChange={(event) => {
            clearMediaPickerPending();
            const file = event.target.files?.[0];
            if (file) openPhotoPreview(file);
            event.target.value = "";
          }}
        />
      </div>

      <Dialog
        open={Boolean(pendingPhoto)}
        onOpenChange={(open) => {
          if (!open) closePhotoPreview();
        }}
      >
        <DialogContent
          showClose={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            focusEditor();
          }}
          className="inset-0 m-0 h-[100dvh] w-screen max-w-none gap-0 rounded-none border-0 bg-black p-0"
        >
          <DialogTitle className="sr-only">Send photo</DialogTitle>
          <DialogDescription className="sr-only">
            Preview your photo and choose Keep in Chat or View Once.
          </DialogDescription>
          {pendingPhoto ? (
            <div className="flex h-full flex-col">
              <div className="ios-safe-top relative flex items-center justify-between px-4 pb-2">
                <StatusBarBackdrop className="bg-black" />
                <button
                  type="button"
                  onClick={closePhotoPreview}
                  className="flex size-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10"
                  aria-label="Cancel photo"
                >
                  <X className="size-5" />
                </button>
                <p className="text-sm font-medium">New photo</p>
                <span className="size-9" />
              </div>

              <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingPhoto.url}
                  alt="Photo preview"
                  className="max-h-full max-w-full object-contain"
                />
                {viewOnce ? (
                  <div className="pointer-events-none absolute inset-4 rounded-3xl border border-amber-400/40 shadow-[inset_0_0_50px_rgba(245,158,11,0.14)]" />
                ) : null}
              </div>

              <div className="shrink-0 space-y-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                <div className="flex justify-center">
                  <div className="flex rounded-full border border-border bg-white/[0.04] p-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setViewOnce(false);
                      }}
                      className={cn(
                        "rounded-full px-3 py-1.5 font-medium transition-colors",
                        !viewOnce
                          ? "bg-white/[0.09] text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      Keep in Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setViewOnce(true);
                      }}
                      className={cn(
                        "flex items-center gap-1 rounded-full px-3 py-1.5 font-medium transition-colors",
                        viewOnce
                          ? "bg-amber-500/20 text-amber-200"
                          : "text-muted-foreground",
                      )}
                    >
                      <Flame className="size-3" />
                      View Once
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      setHd((value) => !value);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wide transition-colors",
                      hd
                        ? "border-[#3797F0]/40 bg-[#3797F0]/15 text-[#9ecbff]"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    HD
                  </button>
                  <span className="text-[10px] text-muted-foreground">
                    {hd ? "2048px · high quality" : "1600px · standard"}
                  </span>
                  <span className="ml-auto text-[10px] text-muted-foreground">
                    {viewOnce ? "disappears after everyone views" : "stays in chat"}
                  </span>
                </div>

                {!viewOnce ? (
                  <Input
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                    placeholder="Add a caption…"
                    className="h-9 text-xs"
                    maxLength={200}
                  />
                ) : null}

                <Button
                  className="w-full"
                  onClick={() => void sendPhoto()}
                  disabled={sending}
                >
                  {sending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : viewOnce ? (
                    <Flame className="size-4" />
                  ) : null}
                  {viewOnce ? "Send View Once" : "Send Photo"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
