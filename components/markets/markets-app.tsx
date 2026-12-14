"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Search, Share, X } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBarBackdrop } from "@/components/status-bar-backdrop";
import { haptics } from "@/lib/haptics";
import { enterSecretiveMode } from "@/lib/secretive";
import {
  baselineQuote,
  DEFAULT_WATCHLIST,
  formatCompact,
  INDEX_QUOTES,
  seriesForTimeframe,
  STOCK_CATALOG,
  stockName,
  TIMEFRAMES,
  type StockMeta,
  type StockQuote,
  type StockSearchResult,
  type StocksPayload,
  type Timeframe,
} from "@/lib/stocks";
import { isIosDevice, useIsStandalone, type BeforeInstallPromptEvent } from "@/lib/pwa";
import { cn } from "@/lib/utils";

const GREEN = "#30D158";
const RED = "#FF453A";

const round = (value: number) => Math.round(value * 100) / 100;

function formatPrice(value: number) {
  if (value >= 1000) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return value.toFixed(2);
}

function Sparkline({
  data,
  width = 64,
  height = 26,
  stroke,
  className,
}: {
  data: number[];
  width?: number;
  height?: number;
  stroke: string;
  className?: string;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 2) - 1;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden
      preserveAspectRatio="none"
    >
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketsApp() {
  const router = useRouter();
  const standalone = useIsStandalone();

  const [quotes, setQuotes] = React.useState<Record<string, StockQuote>>(() => {
    const initial: Record<string, StockQuote> = {};
    for (const symbol of [
      ...DEFAULT_WATCHLIST,
      ...INDEX_QUOTES.map((index) => index.symbol),
    ]) {
      initial[symbol] = baselineQuote(symbol, stockName(symbol));
    }
    return initial;
  });
  const [watchlist, setWatchlist] = React.useState<string[]>(DEFAULT_WATCHLIST);
  const [live, setLive] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [remoteSearch, setRemoteSearch] = React.useState<{
    query: string;
    results: StockSearchResult[];
  }>({ query: "", results: [] });
  const [pillMode, setPillMode] = React.useState<"percent" | "dollar">(
    "percent",
  );
  const [selectedSymbol, setSelectedSymbol] = React.useState<string | null>(
    null,
  );
  const [timeframe, setTimeframe] = React.useState<Timeframe>("1D");
  const [dateLabel, setDateLabel] = React.useState("");
  const [installOpen, setInstallOpen] = React.useState(false);
  const [installPrompt, setInstallPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);

  const liveRef = React.useRef(false);

  React.useEffect(() => {
    liveRef.current = live;
  }, [live]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDateLabel(
        new Date().toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
        }),
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/stocks");
        if (!response.ok) return;
        const data = (await response.json()) as StocksPayload;
        if (cancelled) return;
        setQuotes((prev) => ({ ...prev, ...data.quotes }));
        setLive(Boolean(data.live));
      } catch {
        /* offline: keep the last quotes */
      }
    };
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  React.useEffect(() => {
    const timer = setInterval(() => {
      if (liveRef.current) return;
      setQuotes((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          const quote = next[key];
          const drift = (Math.random() - 0.5) * quote.price * 0.0009;
          const price = Math.max(0.01, round(quote.price + drift));
          const change = round(quote.change + drift);
          const previous = price - change || price;
          next[key] = {
            ...quote,
            price,
            change,
            changePercent: round((change / previous) * 100),
            sparkline: [...quote.sparkline.slice(1), price],
          };
        }
        return next;
      });
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  React.useEffect(() => {
    const query = search.trim();
    if (!query) return;
    const timer = setTimeout(() => {
      void fetch(`/api/stocks?q=${encodeURIComponent(query)}`)
        .then(async (response) => (response.ok ? response.json() : null))
        .then((data: { results?: StockSearchResult[] } | null) => {
          if (data) {
            setRemoteSearch({ query, results: data.results ?? [] });
          }
        })
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  React.useEffect(() => {
    if (standalone) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("install") !== "1") return;
    const timer = setTimeout(() => setInstallOpen(true), 0);
    return () => clearTimeout(timer);
  }, [standalone]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (value.trim().toLowerCase() === "scaatman") {
      setSearch("");
      haptics.success();
      enterSecretiveMode();
      router.push("/?secretive=1");
    }
  };

  const dismissInstall = () => {
    setInstallOpen(false);
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/markets");
    }
  };

  const query = search.trim();
  const localResults = query
    ? STOCK_CATALOG.filter(
        (item) =>
          item.symbol.toLowerCase().includes(query.toLowerCase()) ||
          item.name.toLowerCase().includes(query.toLowerCase()),
      )
    : [];
  const remoteResults =
    remoteSearch.query === query ? remoteSearch.results : [];
  const searchResults = [
    ...localResults,
    ...remoteResults.filter(
      (item) => !localResults.some((local) => local.symbol === item.symbol),
    ),
  ];

  const addToWatchlist = (meta: StockMeta) => {
    haptics.success();
    setWatchlist((prev) =>
      prev.includes(meta.symbol) ? prev : [...prev, meta.symbol],
    );
    setQuotes((prev) =>
      prev[meta.symbol]
        ? prev
        : { ...prev, [meta.symbol]: baselineQuote(meta.symbol, meta.name) },
    );
    setSearch("");
    setSelectedSymbol(meta.symbol);
  };

  const selected = selectedSymbol
    ? quotes[selectedSymbol] ?? baselineQuote(selectedSymbol)
    : null;

  return (
    <div
      className="min-h-dvh bg-black pb-16 text-white"
      style={{
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif",
      }}
    >
      <header className="ios-safe-top relative px-4 pb-2">
        <StatusBarBackdrop className="bg-black" />
        <h1 className="text-[34px] font-bold leading-tight tracking-[-0.02em]">
          Stocks
        </h1>
        <p className="text-[13px] text-[#8E8E93]">{dateLabel || "\u00A0"}</p>
      </header>

      <div className="px-4 py-2">
        <div className="flex items-center gap-2 rounded-[10px] bg-[#1C1C1E] px-3 py-2">
          <Search className="size-4 shrink-0 text-[#8E8E93]" />
          <input
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder="Search"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-[#8E8E93]"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search stocks"
          />
          {search ? (
            <button
              type="button"
              onClick={() => {
                haptics.light();
                setSearch("");
              }}
              aria-label="Clear search"
              className="text-[#8E8E93]"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      {query ? (
        <section className="mt-1">
          <p className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Symbols
          </p>
          {searchResults.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[#8E8E93]">
              No results
            </p>
          ) : (
            <div>
              {searchResults.map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() =>
                    addToWatchlist({ symbol: item.symbol, name: item.name })
                  }
                  className="flex w-full items-center gap-3 border-b border-[#1C1C1E] px-4 py-3 text-left active:bg-white/[0.04]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold">{item.symbol}</p>
                    <p className="truncate text-[11px] text-[#8E8E93]">
                      {item.name}
                    </p>
                  </div>
                  <Plus className="size-4 text-[#30D158]" />
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto px-4 py-2 scrollbar-none">
            {INDEX_QUOTES.map((index) => {
              const quote = quotes[index.symbol];
              const up = (quote?.change ?? 0) >= 0;
              return (
                <div
                  key={index.symbol}
                  className="min-w-[108px] rounded-xl bg-[#1C1C1E] px-3 py-2"
                >
                  <p className="text-[10px] font-medium text-[#8E8E93]">
                    {index.label}
                  </p>
                  <p className="text-[15px] font-semibold tabular-nums">
                    {quote ? formatPrice(quote.price) : "—"}
                  </p>
                  <p
                    className={cn(
                      "text-[11px] font-medium tabular-nums",
                      up ? "text-[#30D158]" : "text-[#FF453A]",
                    )}
                  >
                    {quote
                      ? `${up ? "+" : ""}${quote.changePercent.toFixed(2)}%`
                      : "—"}
                  </p>
                </div>
              );
            })}
          </div>

          <section className="mt-2">
            <div className="flex items-center justify-between px-4 pb-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                Watchlist
              </p>
              <p className="text-[10px] uppercase tracking-wide text-[#636366]">
                {live ? "Live" : "Simulated"} · tap % for $
              </p>
            </div>
            <div>
              {watchlist.map((symbol) => {
                const quote = quotes[symbol];
                if (!quote) return null;
                const up = quote.change >= 0;
                const color = up ? GREEN : RED;
                return (
                  <div
                    key={symbol}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      haptics.light();
                      setSelectedSymbol(symbol);
                      setTimeframe("1D");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        haptics.light();
                        setSelectedSymbol(symbol);
                        setTimeframe("1D");
                      }
                    }}
                    className="flex w-full items-center gap-3 border-b border-[#1C1C1E] px-4 py-3 text-left active:bg-white/[0.04]"
                  >
                    <div className="w-[84px] shrink-0">
                      <p className="text-[15px] font-semibold tracking-tight">
                        {quote.symbol}
                      </p>
                      <p className="truncate text-[11px] text-[#8E8E93]">
                        {quote.name}
                      </p>
                    </div>
                    <Sparkline
                      data={quote.sparkline}
                      stroke={color}
                      className="h-6 min-w-0 flex-1"
                    />
                    <div className="flex shrink-0 flex-col items-end">
                      <p className="text-[15px] font-medium tabular-nums">
                        {formatPrice(quote.price)}
                      </p>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          haptics.selection();
                          setPillMode((mode) =>
                            mode === "percent" ? "dollar" : "percent",
                          );
                        }}
                        className={cn(
                          "mt-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          up
                            ? "bg-[#30D158]/15 text-[#30D158]"
                            : "bg-[#FF453A]/15 text-[#FF453A]",
                        )}
                      >
                        {pillMode === "percent"
                          ? `${up ? "+" : ""}${quote.changePercent.toFixed(2)}%`
                          : `${up ? "+" : ""}${quote.change.toFixed(2)}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedSymbol(null);
        }}
      >
        <DialogContent className="bottom-0 left-0 right-0 top-auto m-0 max-h-[88dvh] w-full max-w-none origin-bottom translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-b-none rounded-t-[22px] border-[#2C2C2E] bg-[#1C1C1E] p-0 scrollbar-none">
          <DialogTitle className="sr-only">
            {selected ? `${selected.symbol} details` : "Stock details"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Price chart, timeframes and market statistics.
          </DialogDescription>
          {selected ? (
            <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/20" />
              <div className="flex items-center gap-2 px-4 pt-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-semibold">{selected.symbol}</p>
                  <p className="truncate text-[12px] text-[#8E8E93]">
                    {selected.name}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[22px] font-semibold tabular-nums">
                    {formatPrice(selected.price)}
                  </p>
                  <p
                    className={cn(
                      "text-[12px] font-medium tabular-nums",
                      selected.change >= 0
                        ? "text-[#30D158]"
                        : "text-[#FF453A]",
                    )}
                  >
                    {selected.change >= 0 ? "+" : ""}
                    {selected.change.toFixed(2)} (
                    {selected.changePercent.toFixed(2)}%)
                  </p>
                </div>
              </div>

              <div className="px-4 pt-3">
                <Sparkline
                  data={seriesForTimeframe(
                    selected.symbol,
                    selected.price,
                    timeframe,
                  )}
                  width={320}
                  height={120}
                  stroke={selected.change >= 0 ? GREEN : RED}
                  className="h-[130px] w-full"
                />
              </div>

              <div className="flex justify-between px-4 pt-3">
                {TIMEFRAMES.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      setTimeframe(tab);
                    }}
                    className={cn(
                      "min-w-11 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                      timeframe === tab
                        ? "bg-white/10 text-white"
                        : "text-[#8E8E93]",
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[#2C2C2E] px-4 pt-4 text-[13px]">
                {[
                  ["Open", formatPrice(selected.open)],
                  ["High", formatPrice(selected.high)],
                  ["Low", formatPrice(selected.low)],
                  ["Vol", formatCompact(selected.volume)],
                  ["Mkt Cap", `$${formatCompact(selected.marketCap)}`],
                  [
                    "Avg Vol",
                    formatCompact(Math.round(selected.volume * 0.82)),
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-2 border-b border-[#2C2C2E]/60 pb-2"
                  >
                    <span className="text-[#8E8E93]">{label}</span>
                    <span className="font-medium tabular-nums">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {installOpen && !standalone ? (
          <>
            <motion.button
              type="button"
              aria-label="Dismiss install sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={dismissInstall}
              className="fixed inset-0 z-40 bg-black/60"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-[#2C2C2E] bg-[#1C1C1E] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-semibold">Install Stocks</h2>
                <button
                  type="button"
                  onClick={dismissInstall}
                  aria-label="Close"
                  className="text-[#8E8E93]"
                >
                  <X className="size-5" />
                </button>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-[#8E8E93]">
                Keep it on your Home Screen for a quiet little market app.
              </p>
              <div className="mt-4 rounded-xl bg-black/30 p-3 text-[12px] leading-relaxed text-[#C7C7CC]">
                {isIosDevice() ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    Tap <Share className="inline size-3.5" /> Share, then
                    <b>Add to Home Screen</b>.
                  </span>
                ) : (
                  <span>
                    Open your browser menu and choose <b>Install app</b> or
                    <b> Add to Home screen</b>.
                  </span>
                )}
              </div>
              {installPrompt ? (
                <button
                  type="button"
                  onClick={() => {
                    haptics.light();
                    void installPrompt.prompt();
                    dismissInstall();
                  }}
                  className="mt-3 w-full rounded-xl bg-white py-2.5 text-[14px] font-semibold text-black"
                >
                  Install Stocks
                </button>
              ) : null}
              <p className="mt-3 text-[10px] leading-relaxed text-[#636366]">
                Psst: type{" "}
                <span className="font-mono text-[#8E8E93]">scaatman</span> in
                the Stocks search bar to unlock Scaat.
              </p>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
