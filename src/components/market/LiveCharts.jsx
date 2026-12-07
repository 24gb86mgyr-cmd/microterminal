import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { fmtTime } from "@/lib/format";
import ChartCell from "@/components/market/ChartCell";

const POLL_MS = 5000;
const SEED_STEP_MS = 5 * 60 * 1000;
const MAX_POINTS = 180;

// One poller for the whole widget. It asks the same feed the board uses, for the
// watchlist only, and appends each tick to that symbol's line — so the graph is
// this desk's data sampled live, not a second source with its own numbers.
export default function LiveCharts({ symbols = [], seed = {} }) {
  const [series, setSeries] = useState({});
  const [meta, setMeta] = useState(seed);
  const [tick, setTick] = useState(null);
  const [stalled, setStalled] = useState(false);
  const key = symbols.join(",");

  useEffect(() => {
    if (!symbols.length) return undefined;
    let alive = true;

    async function poll() {
      try {
        const res = await base44.functions.invoke("marketQuotes", { symbols });
        if (!alive) return;
        const quotes = res.data?.quotes || [];
        const now = Date.now();

        setSeries((prev) => {
          const next = { ...prev };
          quotes.forEach((q) => {
            if (typeof q.price !== "number") return;
            // A symbol seen for the first time starts from the feed's own
            // intraday closes, so the line has context before ticks accumulate.
            const base = next[q.symbol]?.length
              ? next[q.symbol]
              : (q.spark || []).map((price, i, all) => ({
                  t: now - (all.length - 1 - i) * SEED_STEP_MS,
                  price,
                }));
            next[q.symbol] = [...base, { t: now, price: q.price }].slice(-MAX_POINTS);
          });
          return next;
        });

        setMeta((prev) => {
          const next = { ...prev };
          quotes.forEach((q) => {
            next[q.symbol] = q;
          });
          return next;
        });

        setTick(now);
        setStalled(false);
      } catch (err) {
        if (alive) setStalled(true);
      }
    }

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [key]);

  return (
    <section className="panel mt-6 overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand flex items-center gap-1.5">
          <Activity className="h-3 w-3 text-primary/80" /> Live charts
        </h2>
        <span
          className={`num font-mono text-[9px] uppercase tracking-[0.12em] ${
            stalled ? "text-down" : "text-muted-foreground"
          }`}
        >
          {symbols.length} tickers ·{" "}
          {stalled ? "feed stalled" : tick ? `tick ${fmtTime(tick)} · every 5 s` : "connecting"}
        </span>
      </div>

      {symbols.length === 0 ? (
        <p className="px-3.5 py-4 text-[12px] text-muted-foreground">
          Add a ticker to the watchlist and it charts here.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
          {symbols.map((symbol) => (
            <ChartCell
              key={symbol}
              symbol={symbol}
              points={series[symbol] || []}
              quote={meta[symbol] || seed[symbol]}
            />
          ))}
        </div>
      )}
    </section>
  );
}