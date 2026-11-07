import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import SymbolPicker from "@/components/fundamentals/SymbolPicker";
import MetricGroup from "@/components/fundamentals/MetricGroup";
import { fmtTime } from "@/lib/format";

export default function Fundamentals() {
  const [symbol, setSymbol] = useState(
    () => (new URLSearchParams(window.location.search).get("symbol") || "AAPL").toUpperCase()
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [symbols, setSymbols] = useState([]);

  const load = useCallback(async (ticker) => {
    setLoading(true);
    setError("");
    setData(null);
    try {
      const res = await base44.functions.invoke("companyMetrics", { symbol: ticker });
      if (res.data?.error) {
        setError(res.data.error);
      } else {
        setData(res.data);
      }
    } catch (err) {
      setError(err?.response?.data?.error || "The fundamentals feed did not respond.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(symbol);
  }, [symbol, load]);

  useEffect(() => {
    base44.entities.Watchlist.list({ limit: 1 })
      .then((page) => setSymbols((page.items || [])[0]?.symbols || []))
      .catch(() => {});
  }, []);

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-7 sm:px-8">
      <div className="mb-5">
        <h1 className="font-heading text-[27px] leading-none tracking-tight text-foreground sm:text-[32px]">
          Company fundamentals
        </h1>
        <p className="mt-2 font-body text-[12.5px] italic leading-snug text-muted-foreground">
          Basic financials from Finnhub — ratios, margins, growth and risk for one ticker at a time.
        </p>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>

      <SymbolPicker
        symbol={symbol}
        symbols={symbols}
        busy={loading}
        onSubmit={(next) => setSymbol(next)}
      />

      {error && (
        <div className="mb-4 border border-down/40 bg-down/10 px-3.5 py-2.5 text-[12.5px] text-down">
          {error}
        </div>
      )}

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-56 animate-pulse border border-border bg-card" />
          ))}
        </div>
      )}

      {!loading && data && (
        <>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="font-heading text-[18px] text-foreground">{data.symbol}</h2>
            <span className="font-body text-[11.5px] italic text-muted-foreground">
              fetched <span className="num not-italic">{fmtTime(data.updated_at)}</span>
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.groups.map((group) => (
              <MetricGroup key={group.title} group={group} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}