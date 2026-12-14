"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";

import { useChat } from "@/components/chat/chat-provider";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { haptics } from "@/lib/haptics";
import {
  createSearchEntry,
  getCachedSearchEntries,
  indexConversation,
  SearchIndex,
  type SearchEntry,
} from "@/lib/chatSearch";
import { formatRelativeTime } from "@/lib/utils";
import { useVisualViewport } from "@/hooks/useVisualViewport";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const regex = new RegExp(`(${escapeRegExp(needle)})`, "ig");
  return (
    <>
      {text.split(regex).map((part, index) =>
        part.toLowerCase() === needle.toLowerCase() ? (
          <mark
            key={index}
            className="rounded bg-[#3797F0]/30 px-0.5 text-white"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

function mergeById(primary: SearchEntry[], secondary: SearchEntry[]) {
  const map = new Map<string, SearchEntry>();
  for (const entry of primary) map.set(entry.id, entry);
  for (const entry of secondary) {
    if (!map.has(entry.id)) map.set(entry.id, entry);
  }
  return Array.from(map.values());
}

export function ConversationSearch({ onClose }: { onClose: () => void }) {
  const { activeConversation, messages, supabase, revealMessage } = useChat();
  const [query, setQuery] = React.useState("");
  const [entries, setEntries] = React.useState<SearchEntry[]>([]);
  const [indexing, setIndexing] = React.useState(true);
  const [indexedCount, setIndexedCount] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { height } = useVisualViewport();

  const conversationId = activeConversation?.id ?? null;
  const roomKey = activeConversation?.roomKey ?? null;

  React.useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const senderNameFor = React.useCallback(
    (senderId: string | null) => {
      const member = activeConversation?.members.find(
        (entry) => entry.user_id === senderId,
      );
      return member?.nickname || member?.profile?.display_name || "Someone";
    },
    [activeConversation],
  );

  React.useEffect(() => {
    if (!conversationId || !activeConversation) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      setEntries(getCachedSearchEntries(conversationId));
      void indexConversation({
        supabase,
        conversationId,
        roomKey,
        initialMessages: messages,
        senderNameFor,
        onUpdate: (next) => {
          if (cancelled) return;
          setIndexedCount(next.length);
          setEntries((prev) => mergeById(next, prev));
        },
      }).finally(() => {
        if (!cancelled) setIndexing(false);
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, roomKey, supabase]);

  // Absorb Realtime/optimistic messages while the panel is open.
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setEntries((prev) => {
        const ids = new Set(prev.map((entry) => entry.id));
        const additions: SearchEntry[] = [];
        for (const message of messages) {
          const entry = createSearchEntry(message, senderNameFor);
          if (!entry || ids.has(entry.id)) continue;
          ids.add(entry.id);
          additions.push(entry);
        }
        return additions.length ? [...additions, ...prev] : prev;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [messages, senderNameFor]);

  const index = React.useMemo(() => {
    const next = new SearchIndex();
    next.addMany(entries);
    return next;
  }, [entries]);

  const results = React.useMemo(
    () => index.search(query),
    [index, query],
  );

  const openResult = (entry: SearchEntry) => {
    haptics.light();
    revealMessage(entry.message);
    onClose();
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("scaat:jump-to-message", {
          detail: { messageId: entry.id },
        }),
      );
    }, 90);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex flex-col bg-[#050507]"
      style={height ? { height: `${height}px` } : undefined}
    >
      <StatusBarBackdrop className="bg-[#050507]" />
      <div className="ios-safe-top px-3 pb-2">
        <div className="flex items-center justify-between py-2">
          <h2 className="text-sm font-semibold">Search in conversation</h2>
          <button
            type="button"
            onClick={() => {
              haptics.light();
              onClose();
            }}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-white/5 hover:text-foreground"
            aria-label="Close search"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-[#121215] px-3 py-2">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search messages"
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search messages"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="text-muted-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-[max(2rem,env(safe-area-inset-bottom))] scrollbar-thin">
        {indexing ? (
          <div className="flex items-center gap-2 py-2 text-[10px] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            indexing history… {indexedCount} messages
          </div>
        ) : (
          <p className="py-2 text-[10px] text-white/25">
            {indexedCount} messages indexed · searched on this device
          </p>
        )}

        {!query.trim() ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Search className="size-6 text-white/15" />
            <p className="text-xs text-muted-foreground">
              Type to search this conversation.
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-xs text-muted-foreground">
              {indexing ? "Still searching older messages…" : "No matches."}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {results.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => openResult(entry)}
                className="w-full rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-white/[0.03]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                  <span className="truncate">{entry.senderName}</span>
                  <span className="shrink-0">
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-foreground/80">
                  <Highlight text={entry.rawText} query={query} />
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
