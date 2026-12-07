"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Reply, SendHorizontal, X } from "lucide-react";

import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

export function MockChatPreview() {
  const [hearted, setHearted] = React.useState(false);
  const [heartKey, setHeartKey] = React.useState(0);
  const [reply, setReply] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const lastTap = React.useRef(0);

  React.useEffect(() => {
    if (!heartKey) return;
    const timer = setTimeout(() => setHeartKey(0), 700);
    return () => clearTimeout(timer);
  }, [heartKey]);

  const triggerHeart = () => {
    setHeartKey((key) => key + 1);
    setHearted((value) => !value);
  };

  return (
    <div className="relative mx-auto w-full max-w-[360px]">
      <div
        aria-hidden
        className="absolute -inset-6 -z-10 rounded-[40px] bg-[#7C3AED]/10 blur-3xl"
      />
      <div className="overflow-hidden rounded-[28px] border border-white/[0.09] bg-[#0A0A0D]/90 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
        <div className="flex items-center gap-2.5 border-b border-white/[0.05] px-4 py-3">
          <UserAvatar name="Maya" size="sm" online />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">maya</p>
            <p className="text-[10px] text-emerald-400/80">active now</p>
          </div>
          <Lock className="size-3 text-white/20" />
        </div>

        <div
          className="relative flex min-h-[210px] flex-col justify-end gap-3 px-3.5 py-5"
          style={{
            background:
              "radial-gradient(120% 90% at 10% 0%, rgba(124,58,237,0.22) 0%, transparent 55%), radial-gradient(100% 80% at 100% 100%, rgba(55,151,240,0.14) 0%, transparent 60%), #060608",
          }}
        >
          <motion.div
            drag="x"
            dragConstraints={{ left: -64, right: 0 }}
            dragElastic={0.18}
            dragSnapToOrigin
            onDragStart={() => setDragging(true)}
            onDragEnd={(_, info) => {
              setDragging(false);
              if (info.offset.x < -36) setReply("maya");
            }}
            onPointerUp={(event) => {
              if (event.pointerType === "mouse") return;
              const now = Date.now();
              if (now - lastTap.current < 320) triggerHeart();
              lastTap.current = now;
            }}
            onDoubleClick={triggerHeart}
            className={cn(
              "relative w-fit touch-pan-y",
              dragging && "select-none",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "absolute right-0 top-1/2 -z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.06] text-white/40 transition-all",
                dragging && "scale-110 bg-[#3797F0]/20 text-[#7CC0FF]",
              )}
            >
              <Reply className="size-3.5" />
            </span>
            <div className="relative rounded-[18px] rounded-bl-[6px] bg-[#262629] px-3.5 py-2 text-[13px] leading-relaxed text-foreground">
              girl the group chat is unhinged today 😭
              {hearted ? (
                <span className="absolute -bottom-2.5 right-1 rounded-full border border-border bg-[#141417] px-1.5 py-0.5 text-[9px] shadow">
                  ❤️ 1
                </span>
              ) : null}
            </div>

            <AnimatePresence>
              {heartKey > 0 ? (
                <motion.span
                  key={heartKey}
                  initial={{ scale: 0.2, opacity: 0, rotate: -12 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 1.4, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 18 }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl"
                >
                  ❤️
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.div>

          <p className="text-center text-[9px] uppercase tracking-widest text-white/20">
            double tap to ❤️ · drag left to reply
          </p>
        </div>

        {reply ? (
          <div className="mx-3 mt-2 flex items-center gap-2 rounded-lg border-l-2 border-[#3797F0] bg-white/[0.03] px-2.5 py-1.5">
            <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
              Replying to <span className="text-[#7CC0FF]">@{reply}</span>
            </span>
            <button
              type="button"
              onClick={() => setReply(null)}
              aria-label="Cancel reply"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </div>
        ) : null}

        <div className="flex items-center gap-2 px-3 py-3">
          <div className="flex h-9 flex-1 items-center rounded-full border border-white/[0.07] bg-white/[0.03] px-3 text-[11px] text-white/30">
            Message…
          </div>
          <button
            type="button"
            onClick={() => {
              setReply(null);
              setHearted(false);
            }}
            className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#3797F0] to-[#7C3AED] text-white transition-transform hover:scale-105"
            aria-label="Demo send"
          >
            <SendHorizontal className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
