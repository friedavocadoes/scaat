import type { SupabaseClient } from "@supabase/supabase-js";

import { decryptMessageRow } from "@/lib/chat-api";
import type { ChatMessage, MessageRow } from "@/lib/types";

export type SearchEntry = {
  id: string;
  normalizedText: string;
  rawText: string;
  senderName: string;
  createdAt: string;
  message: ChatMessage;
};

const cache = new Map<string, SearchEntry[]>();

export function normalizeSearchText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string) {
  return value.match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function getCachedSearchEntries(conversationId: string) {
  return cache.get(conversationId) ?? [];
}

function mergeEntries(conversationId: string, incoming: SearchEntry[]) {
  const map = new Map(
    (cache.get(conversationId) ?? []).map((entry) => [entry.id, entry]),
  );
  for (const entry of incoming) map.set(entry.id, entry);
  const list = Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  cache.set(conversationId, list);
  return list;
}

export class SearchIndex {
  private entries: SearchEntry[] = [];
  private tokens = new Map<string, Set<number>>();
  private ids = new Set<string>();

  addMany(entries: SearchEntry[]) {
    for (const entry of entries) this.add(entry);
  }

  has(id: string) {
    return this.ids.has(id);
  }

  add(entry: SearchEntry) {
    if (this.ids.has(entry.id)) return;
    this.ids.add(entry.id);
    const index = this.entries.length;
    this.entries.push(entry);
    for (const token of tokenize(entry.normalizedText)) {
      let set = this.tokens.get(token);
      if (!set) {
        set = new Set();
        this.tokens.set(token, set);
      }
      set.add(index);
    }
  }

  search(query: string): SearchEntry[] {
    const normalized = normalizeSearchText(query);
    if (!normalized) return [];
    const words = normalized.split(" ").filter(Boolean);

    let candidates: Set<number> | null = null;
    for (const word of words) {
      const matches = new Set<number>();
      for (const [token, ids] of this.tokens) {
        if (!token.startsWith(word)) continue;
        for (const id of ids) matches.add(id);
      }
      if (candidates === null) {
        candidates = matches;
      } else {
        const next = new Set<number>();
        for (const id of candidates) {
          if (matches.has(id)) next.add(id);
        }
        candidates = next;
      }
      if (candidates.size === 0) break;
    }

    const pool =
      candidates && candidates.size > 0
        ? Array.from(candidates).map((index) => this.entries[index]!)
        : this.entries;

    return pool
      .filter((entry) => entry.normalizedText.includes(normalized))
      .slice(0, 60);
  }
}

export function createSearchEntry(
  message: ChatMessage,
  senderNameFor: (senderId: string | null) => string,
): SearchEntry | null {
  if (message.is_unsent || message.is_expired || message.pending || message.failed) {
    return null;
  }
  const rawText =
    message.payload?.text ?? message.payload?.systemText ?? "";
  if (!rawText.trim()) return null;
  return {
    id: message.id,
    normalizedText: normalizeSearchText(rawText),
    rawText,
    senderName: senderNameFor(message.sender_id),
    createdAt: message.created_at,
    message,
  };
}

/**
 * Indexes the loaded window immediately, then walks older pages and decrypts
 * them in batches. Everything stays in memory for this browser session.
 */
export async function indexConversation({
  supabase,
  conversationId,
  roomKey,
  initialMessages,
  senderNameFor,
  onUpdate,
  maxPages = 20,
}: {
  supabase: SupabaseClient;
  conversationId: string;
  roomKey: CryptoKey | null;
  initialMessages: ChatMessage[];
  senderNameFor: (senderId: string | null) => string;
  onUpdate: (entries: SearchEntry[]) => void;
  maxPages?: number;
}) {
  const initial = initialMessages
    .map((message) => createSearchEntry(message, senderNameFor))
    .filter((entry): entry is SearchEntry => Boolean(entry));
  const merged = mergeEntries(conversationId, initial);
  onUpdate(merged);

  if (!roomKey) return;

  // Resume from the oldest thing already indexed instead of refetching.
  let cursor = merged[merged.length - 1]?.createdAt ?? null;
  for (let page = 0; page < maxPages; page++) {
    let query = supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (cursor) query = query.lt("created_at", cursor);

    const { data, error } = await query;
    if (error || !data?.length) return;

    const rows = (data as MessageRow[]).slice().reverse();
    const decrypted = await Promise.all(
      rows.map((row) => decryptMessageRow(row, roomKey)),
    );
    const entries = decrypted
      .map((message) => createSearchEntry(message, senderNameFor))
      .filter((entry): entry is SearchEntry => Boolean(entry));

    onUpdate(mergeEntries(conversationId, entries));
    cursor = rows[0]?.created_at ?? cursor;
    if (rows.length < 100) return;
  }
}
