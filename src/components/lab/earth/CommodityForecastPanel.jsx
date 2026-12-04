import React, { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { LineChart, RefreshCw } from "lucide-react";
import { COMMODITIES, projectCommodity } from "@/lib/earth";

export default function CommodityForecastPanel({ pressureIndex }) {
  const [symbol, setSymbol] = useState(COMMODITIES[0].symbol);
  const [quotes, setQuotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    base44.functions
      .invoke("marketQuotes", { symbols: COMMODITIES.map((item) => item.symbol) })
      .then((res) => {
        const map = {};
        ((res.data && res.data.quotes) || []).forEach((quote) => {
          map[quote.symbol] = quote;
        });
        setQuotes(map);
        setError("");
      })
      .catch((err) => setError(err?.message || "Quote feed failed."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const quote = quotes[symbol];
  const model = useMemo(() => projectCommodity(quote, pressureIndex), [quote, pressureIndex]);

  const domain = useMemo(() => {
    if (!model) return ["auto", "auto"];
    const values = [];
    model.rows.forEach((row) => {
      if (typeof row.actual === "number") values.push(row.actual);
      if (typeof row.projected === "number") values.push(row.projected);
      if (Array.isArray(row.band)) values.push(...row.band);
    });
    if (!values.length) return ["auto", "auto"];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max((max - min) * 0.12, max * 0.002);
    return [Math.round((min - pad) * 100) / 100, Math.round((max + pad) * 100) / 100];
  }, [model]);

  const tone = model && model.changePct >= 0 ? "text-up" : "text-down";

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <LineChart className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">Commodity projection</span>
          <span className="label-xs hidden sm:inline">price path + supply tilt</span>
        </div>

        <div className="flex items-center gap-1">
          {COMMODITIES.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => setSymbol(item.symbol)}
              className={`rounded-sm border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors ${
                item.symbol === symbol
                  ? "border-primary/60 bg-primary/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={load}
            className="keycap ml-1 flex items-center gap-1 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && <p className="mt-3 font-mono text-[10px] text-down">{error}</p>}

      {!error && !model && loading && (
        <div className="mt-3 h-[190px] animate-pulse rounded-sm bg-secondary" />
      )}

      {!error && !model && !loading && (
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-muted-foreground">
          The quote feed returned no tape for {symbol}. Press refresh to try again.
        </p>
      )}

      {model && (
        <>
          <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-border pt-3">
            <div>
              <div className="num text-[26px] font-semibold leading-none text-foreground">
                {model.last.toFixed(2)}
              </div>
              <div className="label-xs mt-1">
                {quote?.currency || "USD"} · {quote?.name || symbol}
              </div>
            </div>
            <div>
              <div className={`num text-[16px] leading-none ${tone}`}>
                {model.target.toFixed(2)}
              </div>
              <div className="label-xs mt-1">model, {model.days} sessions</div>
            </div>
            <div>
              <div className={`num text-[16px] leading-none ${tone}`}>
                {model.changePct >= 0 ? "+" : ""}
                {model.changePct.toFixed(2)}%
              </div>
              <div className="label-xs mt-1">projected move</div>
            </div>
            <div>
              <div className="num text-[16px] leading-none text-foreground">
                {model.pressure > 0 ? `+${model.pressure}` : model.pressure}
              </div>
              <div className="label-xs mt-1">supply tilt in model</div>
            </div>
          </div>

          <div className="mt-2 h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={model.rows} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 3" vertical={false} />
                <XAxis dataKey="i" hide />
                <YAxis
                  domain={domain}
                  width={46}
                  tick={{ fontSize: 9, fontFamily: "var(--font-mono)", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Area
                  type="monotone"
                  dataKey="band"
                  stroke="none"
                  fill="hsl(var(--primary))"
                  fillOpacity={0.12}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  stroke="hsl(var(--foreground))"
                  strokeWidth={1.6}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="projected"
                  stroke="hsl(var(--primary))"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-[2px] w-4 bg-foreground" /> tape
            </span>
            <span className="flex items-center gap-1">
              <span className="h-[2px] w-4 border-t border-dashed border-primary" /> model
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-4 rounded-sm bg-primary/20" /> 80% band
            </span>
            <span>
              drift {(model.drift * 100).toFixed(2)}%/session · vol {(model.vol * 100).toFixed(2)}% ·{" "}
              {model.samples} tape prints
            </span>
          </p>
        </>
      )}
    </section>
  );
}