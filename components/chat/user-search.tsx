"use client";

import * as React from "react";
import { Check, Search, UserPlus } from "lucide-react";

import { UserAvatar } from "@/components/user-avatar";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useChat } from "@/components/chat/chat-provider";
import type { PublicProfile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export function UserSearch({
  selectedIds,
  onToggle,
  excludeIds = [],
  multiple = false,
  placeholder = "Search by name or @username",
  autoFocus = false,
}: {
  selectedIds: Set<string>;
  onToggle: (profile: PublicProfile) => void;
  excludeIds?: string[];
  multiple?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { searchUsers } = useChat();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PublicProfile[]>([]);
  const [loading, setLoading] = React.useState(true);
  const requestIdRef = React.useRef(0);

  React.useEffect(() => {
    const timer = setTimeout(
      () => {
        const requestId = ++requestIdRef.current;
        setLoading(true);
        searchUsers(query)
          .then((profiles) => {
            if (requestId !== requestIdRef.current) return;
            setResults(
              profiles.filter((profile) => !excludeIds.includes(profile.id)),
            );
          })
          .catch(() => {
            if (requestId === requestIdRef.current) setResults([]);
          })
          .finally(() => {
            if (requestId === requestIdRef.current) setLoading(false);
          });
      },
      query ? 260 : 0,
    );
    return () => clearTimeout(timer);
    // excludeIds intentionally compared by join to avoid re-fetch loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, searchUsers, excludeIds.join(",")]);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          className="pl-9"
          autoFocus={autoFocus}
        />
      </div>

      <div className="max-h-64 min-h-24 overflow-y-auto scrollbar-thin">
        {loading ? (
          <div className="space-y-1 py-1">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 p-2">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-2.5 w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <UserPlus className="size-5 text-white/20" />
            <p className="text-xs text-muted-foreground">
              {query
                ? "No invited member matches that."
                : "Everyone is already here."}
            </p>
          </div>
        ) : (
          <div className="space-y-0.5 py-1">
            {results.map((profile) => {
              const selected = selectedIds.has(profile.id);
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    onToggle(profile);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.05]",
                    selected && "bg-white/[0.05]",
                  )}
                >
                  <UserAvatar
                    name={profile.display_name}
                    username={profile.username}
                    src={profile.avatar_url}
                    size="md"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {profile.display_name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{profile.username}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border transition-colors",
                      selected
                        ? "border-transparent bg-[#3797F0] text-white"
                        : "border-white/15",
                    )}
                  >
                    {selected ? (
                      <Check className="size-3" />
                    ) : multiple ? null : (
                      <span className="size-1.5 rounded-full bg-white/20" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
