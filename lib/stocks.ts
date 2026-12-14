export type StockMeta = {
  symbol: string;
  name: string;
};

export type StockQuote = StockMeta & {
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  marketCap: number;
  sparkline: number[];
};

export type StocksPayload = {
  quotes: Record<string, StockQuote>;
  updatedAt: string;
  live: boolean;
};

export type StockSearchResult = StockMeta & { type?: string };

export const STOCK_CATALOG: StockMeta[] = [
  { symbol: "AAPL", name: "Apple Inc." },
  { symbol: "NVDA", name: "NVIDIA Corp." },
  { symbol: "TSLA", name: "Tesla Inc." },
  { symbol: "MSFT", name: "Microsoft Corp." },
  { symbol: "AMZN", name: "Amazon.com Inc." },
  { symbol: "GOOGL", name: "Alphabet Inc." },
  { symbol: "META", name: "Meta Platforms" },
  { symbol: "AMD", name: "Advanced Micro Devices" },
  { symbol: "NFLX", name: "Netflix Inc." },
  { symbol: "BTC-USD", name: "Bitcoin" },
  { symbol: "SPY", name: "S&P 500 ETF" },
  { symbol: "QQQ", name: "NASDAQ 100 ETF" },
  { symbol: "DIA", name: "Dow Jones ETF" },
  { symbol: "JPM", name: "JPMorgan Chase" },
  { symbol: "V", name: "Visa Inc." },
  { symbol: "MA", name: "Mastercard Inc." },
  { symbol: "DIS", name: "Walt Disney Co." },
  { symbol: "PYPL", name: "PayPal Holdings" },
  { symbol: "SNAP", name: "Snap Inc." },
  { symbol: "UBER", name: "Uber Technologies" },
  { symbol: "LYFT", name: "Lyft Inc." },
  { symbol: "SPOT", name: "Spotify Technology" },
  { symbol: "SHOP", name: "Shopify Inc." },
  { symbol: "SQ", name: "Block Inc." },
  { symbol: "COIN", name: "Coinbase Global" },
  { symbol: "PLTR", name: "Palantir Technologies" },
  { symbol: "SNOW", name: "Snowflake Inc." },
  { symbol: "CRM", name: "Salesforce Inc." },
  { symbol: "ORCL", name: "Oracle Corp." },
  { symbol: "IBM", name: "IBM Corp." },
  { symbol: "INTC", name: "Intel Corp." },
  { symbol: "QCOM", name: "Qualcomm Inc." },
  { symbol: "AVGO", name: "Broadcom Inc." },
  { symbol: "MU", name: "Micron Technology" },
  { symbol: "SMCI", name: "Super Micro Computer" },
  { symbol: "BABA", name: "Alibaba Group" },
  { symbol: "NIO", name: "NIO Inc." },
  { symbol: "RIVN", name: "Rivian Automotive" },
  { symbol: "LCID", name: "Lucid Group" },
  { symbol: "GME", name: "GameStop Corp." },
  { symbol: "AMC", name: "AMC Entertainment" },
  { symbol: "HOOD", name: "Robinhood Markets" },
  { symbol: "SOFI", name: "SoFi Technologies" },
  { symbol: "ABNB", name: "Airbnb Inc." },
  { symbol: "RBLX", name: "Roblox Corp." },
  { symbol: "TTWO", name: "Take-Two Interactive" },
  { symbol: "EA", name: "Electronic Arts" },
  { symbol: "ZM", name: "Zoom Communications" },
  { symbol: "DOCU", name: "DocuSign Inc." },
  { symbol: "TWLO", name: "Twilio Inc." },
  { symbol: "PINS", name: "Pinterest Inc." },
  { symbol: "SPCE", name: "Virgin Galactic" },
];

export const DEFAULT_WATCHLIST = [
  "AAPL",
  "NVDA",
  "TSLA",
  "MSFT",
  "AMZN",
  "GOOGL",
  "META",
  "AMD",
  "NFLX",
  "BTC-USD",
];

export const INDEX_QUOTES = [
  { symbol: "^GSPC", label: "S&P 500" },
  { symbol: "^IXIC", label: "NASDAQ" },
  { symbol: "^DJI", label: "DOW" },
];

const BASE_PRICES: Record<string, number> = {
  AAPL: 242.5,
  NVDA: 187.4,
  TSLA: 428.9,
  MSFT: 512.3,
  AMZN: 238.7,
  GOOGL: 214.8,
  META: 663.2,
  AMD: 168.4,
  NFLX: 1128.5,
  "BTC-USD": 103_842.0,
  SPY: 684.2,
  QQQ: 612.8,
  DIA: 472.5,
  "^GSPC": 6842.12,
  "^IXIC": 20114.6,
  "^DJI": 47251.8,
  JPM: 278.4,
  V: 342.6,
  MA: 586.1,
  DIS: 124.7,
  PYPL: 82.6,
  SNAP: 12.4,
  UBER: 96.3,
  LYFT: 18.2,
  SPOT: 682.5,
  SHOP: 128.4,
  SQ: 72.8,
  COIN: 322.7,
  PLTR: 178.9,
  SNOW: 228.4,
  CRM: 312.6,
  ORCL: 244.8,
  IBM: 288.2,
  INTC: 24.8,
  QCOM: 182.4,
  AVGO: 262.8,
  MU: 142.6,
  SMCI: 52.4,
  BABA: 138.6,
  NIO: 6.4,
  RIVN: 14.8,
  LCID: 3.2,
  GME: 32.6,
  AMC: 4.8,
  HOOD: 128.4,
  SOFI: 22.6,
  ABNB: 142.8,
  RBLX: 62.4,
  TTWO: 228.6,
  EA: 178.4,
  ZM: 88.2,
  DOCU: 92.4,
  TWLO: 128.6,
  PINS: 34.8,
  SPCE: 8.2,
};

const FINNHUB_SYMBOL_MAP: Record<string, string> = {
  "BTC-USD": "BINANCE:BTCUSDT",
};

export function finnhubSymbol(symbol: string) {
  return FINNHUB_SYMBOL_MAP[symbol] ?? symbol;
}

export function stockName(symbol: string) {
  return STOCK_CATALOG.find((item) => item.symbol === symbol)?.name ?? symbol;
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function buildSeries(
  symbol: string,
  basePrice: number,
  points = 28,
  salt = "",
) {
  const random = mulberry32(hashString(`${symbol}:${salt}`));
  const walk: number[] = [];
  let value = 0;
  for (let i = 0; i < points; i++) {
    value += (random() - 0.5) * 0.9;
    walk.push(value);
  }
  const last = walk[walk.length - 1] ?? 0;
  const scale = basePrice * 0.012;
  return walk.map((point) => round(basePrice + (point - last) * scale));
}

export function baselineQuote(symbol: string, name = stockName(symbol)): StockQuote {
  const random = mulberry32(hashString(symbol));
  const price = BASE_PRICES[symbol] ?? round(18 + random() * 460);
  const percent = round((random() - 0.48) * 5, 2);
  const change = round((price * percent) / 100);
  const open = round(price - change * (0.6 + random() * 0.8));
  const high = round(Math.max(price, open) * (1.004 + random() * 0.015));
  const low = round(Math.min(price, open) * (0.985 + random() * 0.008));
  return {
    symbol,
    name,
    price,
    change,
    changePercent: percent,
    open,
    high,
    low,
    volume: Math.round((8 + random() * 90) * 1_000_000),
    marketCap: Math.round(price * (0.4 + random() * 8) * 1_000_000_000),
    sparkline: buildSeries(symbol, price, 28, "day"),
  };
}

export const TIMEFRAMES = ["1D", "1W", "1M", "3M", "1Y"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export function seriesForTimeframe(
  symbol: string,
  price: number,
  timeframe: Timeframe,
) {
  const points =
    timeframe === "1D" ? 32 : timeframe === "1W" ? 40 : timeframe === "1M" ? 52 : 64;
  const series = buildSeries(symbol, price, points, timeframe);
  if (timeframe === "3M" || timeframe === "1Y") {
    const drift = timeframe === "1Y" ? 1.16 : 1.05;
    const adjusted = series.map((value, index) => {
      const factor = 1 + ((drift - 1) * index) / (series.length - 1);
      return round(value * factor);
    });
    adjusted[adjusted.length - 1] = round(price);
    return adjusted;
  }
  return series;
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}
