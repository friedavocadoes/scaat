"use client";

import * as React from "react";

import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptics.selection();
        onCheckedChange(!checked);
      }}
      className={cn(
        "relative h-6 w-11 shrink-0 overflow-hidden rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-[#3797F0]" : "bg-white/10",
        className,
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-0.5 size-5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}
