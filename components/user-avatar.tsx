"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, initials } from "@/lib/utils";

const sizeClasses = {
  xs: "size-6 text-[9px]",
  sm: "size-8 text-[10px]",
  md: "size-10 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-lg",
  "2xl": "size-24 text-2xl",
} as const;

export type AvatarSize = keyof typeof sizeClasses;

export function UserAvatar({
  name,
  username,
  src,
  size = "md",
  online = false,
  className,
  dotClassName,
}: {
  name?: string | null;
  username?: string | null;
  src?: string | null;
  size?: AvatarSize;
  online?: boolean;
  className?: string;
  dotClassName?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar className={cn(sizeClasses[size], "border border-white/[0.06]")}>
        {src ? <AvatarImage src={src} alt={name ?? username ?? "Avatar"} /> : null}
        <AvatarFallback className={cn(sizeClasses[size])}>
          {initials(name || username)}
        </AvatarFallback>
      </Avatar>
      {online ? (
        <span
          className={cn(
            "absolute bottom-0 right-0 size-3 rounded-full border-2 border-black bg-emerald-400",
            dotClassName,
          )}
          aria-label="Online"
        />
      ) : null}
    </span>
  );
}
