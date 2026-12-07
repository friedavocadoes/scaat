import * as React from "react";

import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full min-w-0 rounded-xl border border-border bg-[#0B0B0D] px-3.5 py-2 text-sm text-foreground shadow-inner outline-none transition-[color,box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-[#3797F0]/60 focus-visible:ring-2 focus-visible:ring-[#3797F0]/25 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
