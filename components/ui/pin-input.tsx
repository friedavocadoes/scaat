"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

type PinInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  ariaLabel?: string;
  invalid?: boolean;
  onComplete?: (value: string) => void;
};

export function PinInput({
  value,
  onChange,
  length = 6,
  disabled,
  autoFocus,
  className,
  ariaLabel = "PIN",
  invalid,
  onComplete,
}: PinInputProps) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);
  // Local cells preserve digit positions. The parent remounts this component
  // with a `key` when it needs to clear the PIN externally.
  const [cells, setCells] = React.useState<string[]>(() =>
    Array.from({ length }, (_, index) => value[index] ?? ""),
  );

  const commit = (next: string[]) => {
    haptics.selection();
    setCells(next);
    const joined = next.join("");
    onChange(joined);
    if (next.every(Boolean)) onComplete?.(joined);
  };

  const handleChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) return;
    const next = [...cells];
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, length - index).split("");
      pasted.forEach((char, offset) => {
        next[index + offset] = char;
      });
      commit(next);
      refs.current[Math.min(index + pasted.length, length - 1)]?.focus();
      return;
    }
    next[index] = cleaned;
    commit(next);
    if (index < length - 1) refs.current[index + 1]?.focus();
  };

  const handleKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...cells];
      if (next[index]) {
        next[index] = "";
        commit(next);
      } else if (index > 0) {
        next[index - 1] = "";
        commit(next);
        refs.current[index - 1]?.focus();
      }
    }
    if (event.key === "ArrowLeft" && index > 0) refs.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < length - 1)
      refs.current[index + 1]?.focus();
  };

  return (
    <div
      className={cn("flex w-full items-center justify-center gap-2", className)}
      role="group"
      aria-label={ariaLabel}
    >
      {cells.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          value={digit}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onFocus={(event) => event.currentTarget.select()}
          autoFocus={autoFocus && index === 0}
          disabled={disabled}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          aria-label={`${ariaLabel} digit ${index + 1}`}
          aria-invalid={invalid || undefined}
          className={cn(
            "h-12 min-w-0 max-w-11 flex-1 rounded-xl border border-border bg-[#0B0B0D] text-center font-mono text-lg text-foreground outline-none transition-all focus:border-[#3797F0]/70 focus:ring-2 focus:ring-[#3797F0]/25 disabled:opacity-50",
            invalid && "border-[#ff4d4f]/60",
          )}
        />
      ))}
    </div>
  );
}
