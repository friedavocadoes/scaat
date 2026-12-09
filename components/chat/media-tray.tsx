"use client";

import * as React from "react";
import { Loader2, Search, Smile, Sticker, ImagePlay } from "lucide-react";

import { EmojiPicker } from "@/components/chat/emoji-picker";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";

export type TrayTab = "emoji" | "gif" | "sticker";

const TABS: Array<{ id: TrayTab; label: string; icon: typeof Smile }> = [
  { id: "emoji", label: "Emoji", icon: Smile },
  { id: "gif", label: "GIFs", icon: ImagePlay },
  { id: "sticker", label: "Stickers", icon: Sticker },
];

export function MediaTray({
  tab,
  onTabChange,
  onEmoji,
  onGif,
  onSticker,
}: {
  tab: TrayTab;
  onTabChange: (tab: TrayTab) => void;
  onEmoji: (emoji: string) => void;
  onGif: (item: MediaItem) => void;
  onSticker: (item: MediaItem) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [retryToken, setRetryToken] = React.useState(0);
  const [items, setItems] = React.useState<MediaItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const requestIdRef = React.useRef(0);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 400);
    return () => clearTimeout(timer);
  }, [query]);

  const isMediaTab = tab === "gif" || tab === "sticker";

  React.useEffect(() => {
    if (!isMediaTab) return;
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    // Fetch lifecycle state, not derived render state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ kind: tab, q: debounced });
    fetch(`/api/media/search?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const json = (await response.json()) as {
          items?: MediaItem[];
          error?: string;
        };
        if (!response.ok) throw new Error(json.error ?? "Media search failed.");
        return json;
      })
      .then((json) => {
        if (requestId !== requestIdRef.current) return;
        setItems(json.items ?? []);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (requestId !== requestIdRef.current) return;
        setItems([]);
        setError(
          cause instanceof Error ? cause.message : "Could not load media.",
        );
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });

    return () => controller.abort();
  }, [tab, debounced, isMediaTab, retryToken]);

  return (
    <div className="flex h-[300px] flex-col overflow-hidden rounded-2xl border border-border bg-[#0D0D10] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.95)] sm:h-[380px]">
      <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
        <div className="flex items-center gap-0.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                haptics.selection();
                onTabChange(id);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                tab === id
                  ? "bg-white/[0.08] text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
        <span className="pr-1 text-[10px] text-white/20">
          {isMediaTab ? "Powered by KLIPY" : "Emoji Mart"}
        </span>
      </div>

      {tab === "emoji" ? (
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <EmojiPicker onSelect={onEmoji} />
        </div>
      ) : (
        <>
          <div className="p-2.5 pb-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  tab === "gif" ? "Search GIFs" : "Search stickers"
                }
                className="h-9 rounded-full pl-8 text-xs"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2.5 pt-1.5 scrollbar-thin">
            {loading ? (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {Array.from({ length: 9 }).map((_, index) => (
                  <Skeleton key={index} className="aspect-square rounded-lg" />
                ))}
              </div>
            ) : error ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <p className="text-xs text-muted-foreground">{error}</p>
                <button
                  type="button"
                  className="text-xs text-[#3797F0] hover:underline"
                  onClick={() => setRetryToken((token) => token + 1)}
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                {tab === "gif" ? (
                  <ImagePlay className="size-6 text-white/20" />
                ) : (
                  <Sticker className="size-6 text-white/20" />
                )}
                <p className="text-xs text-muted-foreground">
                  {debounced
                    ? "Nothing found. Try another search."
                    : "Nothing here yet."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {items.map((item) => (
                  <button
                    key={`${item.id}-${item.url}`}
                    type="button"
                    onClick={() =>
                      tab === "gif" ? onGif(item) : onSticker(item)
                    }
                    className={cn(
                      "group relative overflow-hidden rounded-lg border border-transparent bg-white/[0.03] transition-all hover:border-white/10 hover:bg-white/[0.06]",
                      tab === "gif" ? "aspect-square" : "aspect-square",
                    )}
                    title={item.title}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.title}
                      loading="lazy"
                      className={cn(
                        "size-full transition-transform duration-200 group-hover:scale-[1.03]",
                        tab === "sticker"
                          ? "object-contain p-1.5"
                          : "object-cover",
                      )}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center border-t border-border py-1.5 text-[10px] text-muted-foreground">
              <Loader2 className="mr-1 size-3 animate-spin" />
              Loading from KLIPY
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
