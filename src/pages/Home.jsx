import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowDownRight, Cpu, Plus, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import IndexStrip from "@/components/market/IndexStrip";
import QuoteTable from "@/components/market/QuoteTable";
import EarthWindow from "@/components/market/EarthWindow";
import LiveCharts from "@/components/market/LiveCharts";
import { fmtTime, isFresh } from "@/lib/format";
import { marketState, sessionPhrase } from "@/lib/marketHours";

const INDEX_SYMBOLS = ["^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX", "^TNX"];
const DEFAULT_SYMBOLS = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "AMD"];
const POLL_MS = 15000;

export default function Home() {
  const [watchlist, setWatchlist] = useState(null);
  const [quotes, setQuotes] = useState({});
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [failed, setFailed] = useState([]);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const loadQuotes = useCallback(async (symbols) => {
    if (!symbols) return;
    setSyncing(true);
    try {
      const res = await base44.functions.invoke("marketQuotes", {
        symbols: [...INDEX_SYMBOLS, ...symbols],
      });
      const map = {};
      (res.data?.quotes || []).forEach((q) => {
        map[q.symbol] = q;
      });
      setQuotes(map);
      setFailed(res.data?.failed || []);
      setUpdatedAt(res.data?.updated_at || new Date().toISOString());
      setError("");
    } catch (err) {
      setError("Quote feed unreachable — retrying on the next cycle.");
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [wlPage, devicePage] = await Promise.all([
          base44.entities.Watchlist.list({ sort: "created_date", limit: 1 }),
          base44.entities.Device.list({ limit: 1 }),
        ]);
        if (!alive) return;
        let list = (wlPage.items || [])[0];
        if (!list) {
          list = await base44.entities.Watchlist.create({ name: "Core holdings", symbols: DEFAULT_SYMBOLS });
        }
        if (!alive) return;
        setWatchlist(list);
        setDevice((devicePage.items || [])[0] || null);
        await loadQuotes(list.symbols || []);
      } catch (err) {
        if (alive) setError("Could not load your desk — reload to try again.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadQuotes]);

  useEffect(() => {
    if (!watchlist) return undefined;
    const id = setInterval(() => loadQuotes(watchlist.symbols || []), POLL_MS);
    return () => clearInterval(id);
  }, [watchlist, loadQuotes]);

  const indexQuotes = useMemo(
    () => INDEX_SYMBOLS.map((s) => quotes[s]).filter(Boolean),
    [quotes]
  );

  const watchQuotes = useMemo(
    () => (watchlist?.symbols || []).map((s) => quotes[s]).filter(Boolean),
    [watchlist, quotes]
  );

  const missing = useMemo(
    () => (watchlist?.symbols || []).filter((s) => !quotes[s]),
    [watchlist, quotes]
  );

  // First row of the real device payload, built from the live quote with the same
  // terse keys deviceFeed sends: s symbol, p price, c change %, a change. Never canned.
  const payloadPreview = useMemo(() => {
    const sample = (device?.symbols || watchlist?.symbols || []).map((s) => quotes[s]).find(Boolean);
    if (!sample) return '{"d":[]}';
    return JSON.stringify({
      d: [{ s: sample.symbol, p: sample.price, c: sample.change_pct, a: sample.change }],
    });
  }, [device, watchlist, quotes]);

  // Prices come from the regular session only, so outside it they are the last close.
  const session = marketState();

  const gainers = watchQuotes.filter((q) => q.change > 0).length;
  const losers = watchQuotes.filter((q) => q.change < 0).length;

  const deviceOnline = isFresh(device?.last_seen);

  async function saveSymbols(symbols) {
    const updated = await base44.entities.Watchlist.update(watchlist.id, { symbols });
    setWatchlist(updated);
    return updated;
  }

  async function addSymbol(event) {
    event.preventDefault();
    const symbol = input.trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(symbol)) {
      setError("Enter a valid ticker, e.g. AAPL or ^GSPC.");
      return;
    }
    const current = watchlist?.symbols || [];
    if (current.includes(symbol)) {
      setInput("");
      return;
    }
    setBusy(true);
    try {
      const updated = await saveSymbols([...current, symbol]);
      setInput("");
      setError("");
      await loadQuotes(updated.symbols);
    } catch (err) {
      setError("Could not add that ticker.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSymbol(symbol) {
    const current = watchlist?.symbols || [];
    setBusy(true);
    try {
      await saveSymbols(current.filter((s) => s !== symbol));
    } catch (err) {
      setError("Could not remove that ticker.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-44 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[74px] bg-card" />
          ))}
        </div>
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-[24px] font-semibold leading-none tracking-[-0.015em] text-foreground sm:text-[27px]">
              Market board
            </h1>
            <p className="mt-2 font-body text-[12.5px] leading-snug text-muted-foreground">
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              {session.open
                ? " · live every 15 seconds · last tick "
                : ` · ${sessionPhrase(session)} — showing the last regular session · last tick `}
              <span className="num not-italic">{fmtTime(updatedAt)}</span>
            </p>
          </div>
          <button
            onClick={() => loadQuotes(watchlist?.symbols || [])}
            disabled={syncing}
            className="keycap flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-muted-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing" : "Refresh"}
          </button>
        </div>
        <div className="mt-3 border-t border-border" />
      </div>

      {error && (
        <div className="mb-4 rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] text-down">{error}</div>
      )}

      <IndexStrip indices={indexQuotes} />

      <LiveCharts symbols={watchlist?.symbols || []} seed={quotes} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="title-hand flex items-baseline gap-2">
              Watchlist
              <span className="font-body text-[12px] text-muted-foreground">
                {watchlist?.name || "Core holdings"}
              </span>
            </h2>
            <form onSubmit={addSymbol} className="flex items-center gap-1.5">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Add ticker"
                aria-label="Add ticker to watchlist"
                className="num h-7 w-28 rounded-[3px] border border-border bg-card px-2 text-[11px] uppercase text-foreground placeholder:normal-case placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
              />
              <button
                type="submit"
                disabled={busy}
                className="keycap flex h-7 items-center gap-1 px-2 text-[11px] text-muted-foreground disabled:opacity-50"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </form>
          </div>
          <QuoteTable quotes={watchQuotes} pending={missing} onRemove={removeSymbol} />
          {failed.length > 0 && (
            <p className="mt-2 num text-[10px] text-muted-foreground">
              No data returned for {failed.join(", ")} — check the symbol.
            </p>
          )}
        </section>

        <aside className="space-y-6">
          <EarthWindow />

          <div className="panel overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-border px-3.5 py-2.5">
              <h2 className="title-hand flex items-center gap-1.5">
                <Cpu className="h-3 w-3 text-primary/80" /> Device bridge
              </h2>
              <Link to="/device" className="text-[11px] text-muted-foreground hover:text-primary">
                Configure
              </Link>
            </div>
            <div className="space-y-2.5 px-3.5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Status</span>
                <span className={`num text-[11px] ${deviceOnline ? "text-up" : "text-muted-foreground"}`}>
                  {deviceOnline ? "Polling" : "Silent"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">C5 bridge</span>
                <span className="num text-[11px] text-foreground">{device?.host || "10.0.0.92"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Push interval</span>
                <span className="num text-[11px] text-foreground">{device?.refresh_seconds || 15}s</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Symbols</span>
                <span className="num text-[11px] text-foreground">
                  {(device?.symbols || watchlist?.symbols || []).length}
                </span>
              </div>
              <pre className="mt-1 overflow-x-auto rounded-sm border border-border bg-secondary p-2 num text-[10px] leading-relaxed text-muted-foreground">
{payloadPreview}
              </pre>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="panel px-3.5 py-3">
              <div className="label-xs">Gainers</div>
              <div className="num mt-1.5 flex items-center gap-1 text-[18px] text-up">
                <ArrowUpRight className="h-4 w-4" /> {gainers}
              </div>
            </div>
            <div className="panel px-3.5 py-3">
              <div className="label-xs">Losers</div>
              <div className="num mt-1.5 flex items-center gap-1 text-[18px] text-down">
                <ArrowDownRight className="h-4 w-4" /> {losers}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}