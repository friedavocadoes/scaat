import { connection, NextResponse, type NextRequest } from "next/server";

import {
  baselineQuote,
  DEFAULT_WATCHLIST,
  finnhubSymbol,
  INDEX_QUOTES,
  STOCK_CATALOG,
  stockName,
  type StockQuote,
  type StockSearchResult,
} from "@/lib/stocks";

type FinnhubQuote = {
  c?: number;
  d?: number;
  dp?: number;
  h?: number;
  l?: number;
  o?: number;
  pc?: number;
  t?: number;
};

type FinnhubSearch = {
  result?: Array<{
    symbol?: string;
    description?: string;
    type?: string;
  }>;
};

const round = (value: number) => Math.round(value * 100) / 100;

const quoteCache = new Map<
  string,
  { data: FinnhubQuote | null; at: number }
>();
const QUOTE_TTL = 60_000;

async function fetchFinnhubQuote(symbol: string) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  // Finnhub's free tier does not serve index symbols; those stay simulated.
  if (symbol.startsWith("^")) return null;

  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.at < QUOTE_TTL) return cached.data;

  try {
    const response = await fetch(
      `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(
        finnhubSymbol(symbol),
      )}&token=${key}`,
      { next: { revalidate: 60 } },
    );
    if (!response.ok) {
      quoteCache.set(symbol, { data: null, at: Date.now() });
      return null;
    }
    const data = (await response.json()) as FinnhubQuote;
    if (typeof data.c !== "number" || data.c <= 0) {
      quoteCache.set(symbol, { data: null, at: Date.now() });
      return null;
    }
    // Market-closed quotes are stale; let the client simulate micro-ticks.
    if (
      typeof data.t === "number" &&
      Date.now() / 1000 - data.t > 15 * 60
    ) {
      quoteCache.set(symbol, { data: null, at: Date.now() });
      return null;
    }
    quoteCache.set(symbol, { data, at: Date.now() });
    return data;
  } catch {
    quoteCache.set(symbol, { data: null, at: Date.now() });
    return null;
  }
}

async function fetchFinnhubSearch(query: string): Promise<StockSearchResult[]> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];
  try {
    const response = await fetch(
      `https://finnhub.io/api/v1/search?q=${encodeURIComponent(
        query,
      )}&token=${key}`,
      { next: { revalidate: 60 } },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as FinnhubSearch;
    return (data.result ?? [])
      .filter((item) => item.symbol && item.description)
      .slice(0, 20)
      .map((item) => ({
        symbol: item.symbol as string,
        name: item.description as string,
        type: item.type,
      }));
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  await connection();

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim();

  if (query) {
    const needle = query.toLowerCase();
    const local = STOCK_CATALOG.filter(
      (item) =>
        item.symbol.toLowerCase().includes(needle) ||
        item.name.toLowerCase().includes(needle),
    ).slice(0, 20);
    const remote = await fetchFinnhubSearch(query);
    const merged = [
      ...local,
      ...remote.filter(
        (item) => !local.some((entry) => entry.symbol === item.symbol),
      ),
    ].slice(0, 30);
    return NextResponse.json({ results: merged });
  }

  const symbols = [
    ...DEFAULT_WATCHLIST,
    ...INDEX_QUOTES.map((index) => index.symbol),
  ];
  const quotes: Record<string, StockQuote> = {};
  let live = false;

  await Promise.all(
    symbols.map(async (symbol) => {
      const base = baselineQuote(symbol, stockName(symbol));
      const data = await fetchFinnhubQuote(symbol);
      if (!data) {
        quotes[symbol] = base;
        return;
      }
      live = true;
      const price = round(data.c as number);
      const change = round(data.d ?? base.change);
      quotes[symbol] = {
        ...base,
        price,
        change,
        changePercent: round(data.dp ?? (price ? (change / price) * 100 : 0)),
        open: round(data.o ?? base.open),
        high: round(data.h ?? base.high),
        low: round(data.l ?? base.low),
        sparkline: base.sparkline.map((point, index, all) =>
          index === all.length - 1 ? price : round(point + change * (index / all.length)),
        ),
      };
    }),
  );

  return NextResponse.json({
    quotes,
    updatedAt: new Date().toISOString(),
    live,
  });
}
