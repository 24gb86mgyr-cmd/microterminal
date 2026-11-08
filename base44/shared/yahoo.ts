// Live quote lookup against Yahoo Finance's public chart endpoint.
// One request per symbol, batched so the worker never opens more than a few sockets.

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json",
};

export const INDEX_SYMBOLS = ["^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX", "^TNX"];

export const DEFAULT_SYMBOLS = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "AMD"];

// The macro tape the hardware loops by default: index proxies, gold, crude, crypto.
export const TAPE_SYMBOLS = ["SPY", "QQQ", "DIA", "GLD", "CL=F", "BTC-USD", "ETH-USD", "IWM"];

const MAX_SYMBOLS = 24;

export function normalizeSymbols(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of input) {
    const symbol = String(raw || "").trim().toUpperCase();
    if (!symbol) continue;
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(symbol)) continue;
    if (seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
    if (out.length >= MAX_SYMBOLS) break;
  }
  return out;
}

function downsample(values, count = 26) {
  if (values.length <= count) return values;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(values[Math.round((i * (values.length - 1)) / (count - 1))]);
  }
  return out;
}

export async function fetchQuote(symbol) {
  try {
    const url =
      "https://query1.finance.yahoo.com/v8/finance/chart/" +
      encodeURIComponent(symbol) +
      "?range=1d&interval=5m&includePrePost=false";
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(9000) });
    if (!res.ok) return null;
    const data = await res.json();
    const result = data && data.chart && data.chart.result && data.chart.result[0];
    if (!result || !result.meta) return null;

    const meta = result.meta;
    const price = typeof meta.regularMarketPrice === "number" ? meta.regularMarketPrice : null;
    if (price === null) return null;

    const closes = ((result.indicators && result.indicators.quote && result.indicators.quote[0] &&
      result.indicators.quote[0].close) || []).filter((n) => typeof n === "number");

    const previous = typeof meta.chartPreviousClose === "number"
      ? meta.chartPreviousClose
      : typeof meta.previousClose === "number"
      ? meta.previousClose
      : price;
    const change = price - previous;
    const changePct = previous ? (change / previous) * 100 : 0;

    return {
      symbol,
      name: meta.shortName || meta.longName || meta.symbol || symbol,
      price: Number(price.toFixed(2)),
      change: Number(change.toFixed(2)),
      change_pct: Number(changePct.toFixed(2)),
      previous_close: Number(previous.toFixed(2)),
      day_high: meta.regularMarketDayHigh ? Number(meta.regularMarketDayHigh.toFixed(2)) : null,
      day_low: meta.regularMarketDayLow ? Number(meta.regularMarketDayLow.toFixed(2)) : null,
      volume: meta.regularMarketVolume || null,
      currency: meta.currency || "USD",
      spark: downsample(closes.length ? closes : [previous, price]).map((n) => Number(n.toFixed(2))),
    };
  } catch {
    return null;
  }
}

export async function fetchQuotes(symbols) {
  const list = normalizeSymbols(symbols);
  const quotes = [];
  const failures = [];

  for (let i = 0; i < list.length; i += 5) {
    const batch = list.slice(i, i + 5);
    const settled = await Promise.allSettled(batch.map((s) => fetchQuote(s)));
    settled.forEach((result, index) => {
      if (result.status === "fulfilled" && result.value) quotes.push(result.value);
      else failures.push(batch[index]);
    });
  }

  const order = new Map(list.map((s, i) => [s, i]));
  quotes.sort((a, b) => (order.get(a.symbol) ?? 99) - (order.get(b.symbol) ?? 99));
  return { quotes, failures };
}