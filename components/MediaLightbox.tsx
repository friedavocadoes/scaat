"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X } from "lucide-react";

export function MediaLightbox({
  open,
  src,
  senderName,
  createdAt,
  caption,
  onClose,
  onJump,
}: {
  open: boolean;
  src: string | null;
  senderName?: string;
  createdAt?: string;
  caption?: string;
  onClose: () => void;
  onJump?: () => void;
}) {
  const dragged = React.useRef(false);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !src || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex h-[100dvh] w-screen flex-col overflow-hidden bg-black/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close media preview"
        className="absolute inset-0 z-0 cursor-zoom-out"
      />

      <div className="pointer-events-none relative z-10 flex h-full flex-col">
        <header className="ios-safe-top pointer-events-auto flex shrink-0 items-center gap-3 px-4 pb-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 backdrop-blur transition-colors hover:bg-white/15"
          >
            <X className="size-5" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            {senderName ? (
              <p className="truncate text-xs font-semibold text-white/80">
                {senderName}
              </p>
            ) : null}
            {createdAt ? (
              <p className="truncate text-[10px] text-white/35">
                {new Date(createdAt).toLocaleString()}
              </p>
            ) : null}
          </div>
          {onJump ? (
            <button
              type="button"
              onClick={onJump}
              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-medium text-white/80 backdrop-blur transition-colors hover:bg-white/15"
            >
              Jump to message
            </button>
          ) : (
            <span className="size-9 shrink-0" />
          )}
        </header>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4">
          <motion.div
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={0.18}
            dragSnapToOrigin
            onDragStart={() => {
              dragged.current = true;
            }}
            onDragEnd={(_, info) => {
              setTimeout(() => {
                dragged.current = false;
              }, 80);
              if (info.offset.y > 80 || info.velocity.y > 500) onClose();
            }}
            onClick={(event) => {
              if (dragged.current) return;
              if (event.target === event.currentTarget) onClose();
            }}
            className="pointer-events-auto flex h-full w-full touch-pan-x items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="Shared media"
              draggable={false}
              onClick={(event) => event.stopPropagation()}
              className="h-auto max-h-full w-auto max-w-full select-none rounded-lg object-contain"
            />
          </motion.div>
        </div>

        <footer className="pointer-events-auto shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-1 text-center">
          {caption ? (
            <p className="mx-auto max-w-md text-xs leading-relaxed text-white/55">
              {caption}
            </p>
          ) : (
            <span className="block h-px" />
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
