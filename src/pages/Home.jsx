import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowDownRight, Bell, Cpu, Plus, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import IndexStrip from "@/components/market/IndexStrip";
import QuoteTable from "@/components/market/QuoteTable";
import { fmtTime, isFresh } from "@/lib/format";

const INDEX_SYMBOLS = ["^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX", "^TNX"];
const DEFAULT_SYMBOLS = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "AMD"];
const POLL_MS = 15000;

export default function Home() {
  const [watchlist, setWatchlist] = useState(null);
  const [quotes, setQuotes] = useState({});
  const [alerts, setAlerts] = useState([]);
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
        const [wlPage, alertPage, devicePage] = await Promise.all([
          base44.entities.Watchlist.list({ sort: "created_date", limit: 1 }),
          base44.entities.Alert.list({ sort: "created_date", limit: 100 }),
          base44.entities.Device.list({ limit: 1 }),
        ]);
        if (!alive) return;
        let list = (wlPage.items || [])[0];
        if (!list) {
          list = await base44.entities.Watchlist.create({ name: "Core holdings", symbols: DEFAULT_SYMBOLS });
        }
        if (!alive) return;
        setWatchlist(list);
        setAlerts(alertPage.items || []);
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

  useEffect(() => {
    const armed = alerts.filter((a) => a.active);
    if (!armed.length) return;
    armed.forEach(async (alert) => {
      const quote = quotes[alert.symbol];
      if (!quote) return;
      const hit = alert.condition === "above" ? quote.price >= alert.target_price : quote.price <= alert.target_price;
      if (!hit) return;
      const patch = { active: false, triggered_at: new Date().toISOString(), triggered_price: quote.price };
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, ...patch } : a)));
      try {
        await base44.entities.Alert.update(alert.id, patch);
      } catch (err) {
        /* keep the local trigger state */
      }
    });
  }, [quotes, alerts]);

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

  const gainers = watchQuotes.filter((q) => q.change > 0).length;
  const losers = watchQuotes.filter((q) => q.change < 0).length;

  const recentTriggers = alerts.filter(
    (a) => a.triggered_at && Date.now() - new Date(a.triggered_at).getTime() < 15 * 60 * 1000
  );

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
            <h1 className="font-heading text-[27px] leading-none tracking-tight text-foreground sm:text-[32px]">
              Market board
            </h1>
            <p className="mt-2 font-body text-[12.5px] italic leading-snug text-muted-foreground">
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              {" · live every 15 seconds · last tick "}
              <span className="num not-italic">{fmtTime(updatedAt)}</span>
            </p>
          </div>
          <button
            onClick={() => loadQuotes(watchlist?.symbols || [])}
            disabled={syncing}
            className="flex shrink-0 items-center gap-1.5 border border-border px-2.5 py-1.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing" : "Refresh"}
          </button>
        </div>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>

      {error && (
        <div className="mb-4 rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] text-down">{error}</div>
      )}

      {recentTriggers.length > 0 && (
        <div className="mb-4 space-y-px overflow-hidden rounded-sm border border-primary/30">
          {recentTriggers.slice(0, 3).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 bg-primary/10 px-3.5 py-2">
              <span className="text-[12px] text-primary">
                {a.symbol} crossed {a.condition} {a.target_price}
              </span>
              <span className="num text-[11px] text-primary/80">{fmtTime(a.triggered_at)}</span>
            </div>
          ))}
        </div>
      )}

      <IndexStrip indices={indexQuotes} />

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
                className="num h-7 w-28 border border-border bg-card px-2 text-[11px] uppercase text-foreground placeholder:normal-case placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex h-7 items-center gap-1 border border-border px-2 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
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
          <div>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="title-hand flex items-center gap-1.5">
                <Bell className="h-3 w-3 text-primary/80" /> Price alerts
              </h2>
              <Link to="/alerts" className="text-[11px] text-muted-foreground hover:text-primary">
                Manage
              </Link>
            </div>
            <div className="divide-y divide-border/70 overflow-hidden rounded-md border border-border bg-card">
              {alerts.length === 0 && (
                <div className="px-3.5 py-6 text-center">
                  <p className="text-[12px] text-muted-foreground">No alerts yet.</p>
                  <Link to="/alerts" className="mt-2 inline-block text-[11px] text-primary hover:underline">
                    Create your first alert
                  </Link>
                </div>
              )}
              {alerts.slice(0, 5).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="num text-[12px] text-foreground">{a.symbol}</div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {a.condition} {a.target_price}
                      {a.note ? ` · ${a.note}` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    {a.triggered_at ? (
                      <span className="border border-primary/40 px-1.5 py-0.5 text-[10px] text-primary">
                        Triggered
                      </span>
                    ) : a.active ? (
                      <span className="text-[11px] text-muted-foreground">Armed</span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Off</span>
                    )}
                    {a.triggered_at && (
                      <div className="num mt-1 text-[10px] text-muted-foreground">{fmtTime(a.triggered_at)}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-md border border-border bg-card">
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
                <span className="text-[11px] text-muted-foreground">Host</span>
                <span className="num text-[11px] text-foreground">{device?.host || "172.20.2.1"}</span>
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
              <pre className="mt-1 overflow-x-auto rounded-sm border border-border bg-background/60 p-2 num text-[10px] leading-relaxed text-muted-foreground">
{`{"d":[{"s":"NVDA","p":208.65,"c":3.26}]}`}
              </pre>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="border border-border bg-card px-3.5 py-3">
              <div className="font-heading text-[13px] text-muted-foreground">Gainers</div>
              <div className="num mt-1 flex items-center gap-1 text-[16px] text-up">
                <ArrowUpRight className="h-4 w-4" /> {gainers}
              </div>
            </div>
            <div className="border border-border bg-card px-3.5 py-3">
              <div className="font-heading text-[13px] text-muted-foreground">Losers</div>
              <div className="num mt-1 flex items-center gap-1 text-[16px] text-down">
                <ArrowDownRight className="h-4 w-4" /> {losers}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}