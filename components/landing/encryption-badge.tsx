"use client";

import * as React from "react";
import { Lock, ShieldCheck } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const TARGET = "AES-GCM 256-bit active. Your secrets are safe... mostly 👀";
const SCRAMBLE = "!<>-_\\/[]{}—=+*^?#01アイウエオ▮";

function ScrambleText({ target }: { target: string }) {
  const [display, setDisplay] = React.useState("");

  React.useEffect(() => {
    const characters = Array.from(target);
    let frame = 0;
    const total = 46;
    const interval = setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / total);
      const revealed = Math.floor(characters.length * progress);
      setDisplay(
        characters
          .map((char, index) => {
            if (index < revealed || char === " ") return char;
            return SCRAMBLE[
              Math.floor(Math.random() * SCRAMBLE.length)
            ] as string;
          })
          .join(""),
      );
      if (frame >= total) {
        clearInterval(interval);
        setDisplay(target);
      }
    }, 34);
    return () => clearInterval(interval);
  }, [target]);

  return (
    <span className="font-mono text-[11px] leading-relaxed text-emerald-300/90">
      {display || "▮"}
    </span>
  );
}

export function EncryptionBadge() {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-muted-foreground backdrop-blur transition-colors hover:border-white/15 hover:text-foreground sm:text-[11px]"
        >
          <Lock className="size-3 text-emerald-400/80" />
          End-to-end encrypted
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[290px] border-white/10 bg-[#0C0C0F]/95 backdrop-blur-xl"
      >
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          <ShieldCheck className="size-3 text-emerald-400" />
          cipher status
        </div>
        {open ? <ScrambleText target={TARGET} /> : null}
        <div className="mt-2 border-t border-border/70 pt-2 text-[10px] text-white/25">
          keys never leave this device
        </div>
      </PopoverContent>
    </Popover>
  );
}
