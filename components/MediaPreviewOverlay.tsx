"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Flame, Loader2, SendHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export function MediaPreviewOverlay({
  photo,
  sending,
  onClose,
  onSend,
}: {
  photo: { file: File; url: string };
  sending: boolean;
  onClose: () => void;
  onSend: (options: {
    viewOnce: boolean;
    hd: boolean;
    caption: string;
  }) => Promise<void>;
}) {
  const [viewOnce, setViewOnce] = React.useState(false);
  const [hd, setHd] = React.useState(false);
  const [caption, setCaption] = React.useState("");
  const { height, offsetTop, isKeyboardOpen } = useVisualViewport();

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      style={{
        height: height > 0 ? `${height}px` : "100dvh",
        top: offsetTop ? `${offsetTop}px` : 0,
      }}
      className="fixed inset-x-0 z-[100] flex h-[100dvh] flex-col overflow-hidden bg-black"
    >
      <div className="ios-safe-top relative flex shrink-0 items-center justify-between px-4 pb-2">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/85 to-transparent"
        />
        <button
          type="button"
          onClick={() => {
            haptics.light();
            onClose();
          }}
          aria-label="Discard photo"
          className="relative z-10 flex size-9 items-center justify-center rounded-full bg-white/10 text-white/80 backdrop-blur transition-colors hover:bg-white/15"
        >
          <X className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.light();
            setHd((value) => !value);
          }}
          aria-pressed={hd}
          className={cn(
            "relative z-10 rounded-full border px-3 py-1 text-[10px] font-bold tracking-wide backdrop-blur transition-colors",
            hd
              ? "border-[#3797F0]/50 bg-[#3797F0]/20 text-[#9ecbff]"
              : "border-white/15 bg-black/30 text-white/50",
          )}
        >
          HD
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt="Photo preview"
          className="h-auto max-h-full w-auto max-w-full select-none rounded-2xl object-contain"
        />
        {viewOnce ? (
          <span className="absolute bottom-4 right-4 flex items-center gap-1 rounded-full border border-amber-400/30 bg-black/60 px-2.5 py-1 text-[10px] font-medium text-amber-100 backdrop-blur">
            <Flame className="size-3" />
            View once • deletes after opening
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "shrink-0",
          isKeyboardOpen
            ? "px-3 py-2"
            : "px-3 pb-[max(10px,calc(env(safe-area-inset-bottom)-8px))] pt-2",
        )}
      >
        <div className="flex justify-center">
          <div className="flex rounded-full border border-border bg-white/[0.04] p-1 text-[11px]">
            <button
              type="button"
              onClick={() => {
                haptics.light();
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
                haptics.light();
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

        <div className="mt-2 flex items-center gap-2">
          {!viewOnce ? (
            <input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Add a caption…"
              maxLength={200}
              className="h-10 min-w-0 flex-1 rounded-full border border-border bg-[#121215] px-3.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-white/15 sm:text-xs"
            />
          ) : null}
          <Button
            className={cn("h-10 shrink-0", viewOnce && "flex-1")}
            onClick={() => void onSend({ viewOnce, hd, caption: caption.trim() })}
            disabled={sending}
          >
            {sending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <SendHorizontal className="size-4" />
            )}
            Send
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
