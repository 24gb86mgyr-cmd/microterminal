import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import { OIL_SYMBOLS, pressureIndex, readPressure } from "@/lib/flows";
import { fmtPct, fmtPrice, fmtTime } from "@/lib/format";
import { RefreshCw } from "lucide-react";

const TONE_TEXT = { up: "text-up", down: "text-down", flat: "text-muted-foreground" };
const TONE_BG = { up: "bg-up", down: "bg-down", flat: "bg-muted-foreground" };

export default function Flows() {
  const [flow, setFlow] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const [flowResult, quoteResult] = await Promise.allSettled([
      base44.functions.invoke("labPublicData", { dataset: "flow" }),
      base44.functions.invoke("marketQuotes", { symbols: OIL_SYMBOLS }),
    ]);

    if (flowResult.status === "fulfilled" && flowResult.value.data && !flowResult.value.data.error) {
      setFlow(flowResult.value.data);
    } else {
      setError("PortWatch did not answer. Transit counts are the input to everything on this page.");
    }

    if (quoteResult.status === "fulfilled" && quoteResult.value.data) {
      setQuotes(quoteResult.value.data.quotes || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const rows = flow?.rows || [];
  const pressure = pressureIndex(rows);
  const oil = quotes.find((quote) => quote.symbol === "CL=F") || quotes[0] || null;
  const read = readPressure(oil ? oil.change_pct : null, pressure.index);
  const marker = ((pressure.index + 100) / 200) * 100;

  return (
    <InstrumentPage
      n="13"
      title="Flows"
      subtitle="Tanker transits through the chokepoints, weighted into one supply-pressure reading and set against the front-month crude print."
      status={flow ? `AS OF ${flow.as_of || "—"}` : "NO FLOW DATA"}
      statusTone={flow ? "up" : "muted"}
    >
      {loading ? (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-md border border-border bg-card" />
          <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            {OIL_SYMBOLS.map((symbol) => {
              const quote = quotes.find((item) => item.symbol === symbol);
              return (
                <div key={symbol} className="rounded-md border border-border bg-card px-3.5 py-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="num text-[11px] tracking-[0.1em] text-muted-foreground">{symbol}</span>
                    <span
                      className={`num text-[11px] ${
                        !quote ? "text-muted-foreground" : quote.change_pct >= 0 ? "text-up" : "text-down"
                      }`}
                    >
                      {quote ? fmtPct(quote.change_pct) : "—"}
                    </span>
                  </div>
                  <div className="num mt-1 text-[18px] text-foreground">{quote ? fmtPrice(quote.price) : "—"}</div>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] text-down">
              {error}
              <button onClick={load} className="ml-2 underline underline-offset-2">
                retry
              </button>
            </div>
          )}

          <section className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
              <h2 className="label-xs">Supply pressure index</h2>
              <div className="flex items-center gap-2">
                <span className={`num text-[10px] ${TONE_TEXT[pressure.tone]}`}>
                  {pressure.label.toUpperCase()} · {pressure.index > 0 ? "+" : ""}
                  {pressure.index}
                </span>
                <button
                  onClick={load}
                  aria-label="Refresh flows"
                  className="text-muted-foreground transition-colors hover:text-primary"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="px-3.5 py-4">
              <div className="relative h-2 w-full rounded-sm bg-secondary">
                <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
                <div
                  className={`absolute top-1/2 h-3 w-1 -translate-y-1/2 ${TONE_BG[pressure.tone]}`}
                  style={{ left: `calc(${marker}% - 2px)` }}
                />
              </div>
              <div className="num mt-1 flex justify-between text-[9px] tracking-[0.1em] text-muted-foreground">
                <span>−100 LOOSENING</span>
                <span>0</span>
                <span>TIGHTENING +100</span>
              </div>

              <p className="mt-3 text-[12px] leading-relaxed text-foreground">{read.verdict}</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{read.detail}</p>
              <p className="num mt-2 text-[10px] text-muted-foreground">
                Coverage {pressure.coverage}% of the weighted chokepoints · {pressure.contributions.length} reporting ·
                as of {flow?.as_of || "—"} · pulled {fmtTime(flow?.retrieved_at)}
              </p>
            </div>

            {pressure.contributions.length > 0 && (
              <table className="w-full border-t border-border">
                <thead>
                  <tr className="border-b border-border/70">
                    {["Chokepoint", "7d avg", "28d avg", "Δ", "Pull"].map((head) => (
                      <th key={head} className="label-xs px-3 py-1.5 text-left font-normal last:text-right">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {pressure.contributions.map((row) => (
                    <tr key={row.label}>
                      <td className="px-3 py-1.5 text-[11px] text-foreground">
                        {row.label}
                        <span className="num pl-1.5 text-[9px] text-muted-foreground">{row.weight}</span>
                      </td>
                      <td className="num px-3 py-1.5 text-[11px] text-muted-foreground">{row.avg7 ?? "—"}</td>
                      <td className="num px-3 py-1.5 text-[11px] text-muted-foreground">{row.avg28 ?? "—"}</td>
                      <td className={`num px-3 py-1.5 text-[11px] ${row.delta >= 0 ? "text-up" : "text-down"}`}>
                        {fmtPct(row.delta)}
                      </td>
                      <td
                        className={`num px-3 py-1.5 text-right text-[11px] ${
                          row.contribution >= 0 ? "text-up" : "text-down"
                        }`}
                      >
                        {row.contribution > 0 ? "+" : ""}
                        {row.contribution}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="rounded-md border border-border bg-card px-3.5 py-3">
            <div className="label-xs">How this is built</div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
              A chokepoint moving fewer tankers than its own 28-day baseline is treated as supply friction, which pulls
              the index up; more transits pull it down. Weights follow crude share of transit volume: Hormuz 0.22,
              Bab el-Mandeb 0.18, Suez 0.18, Malacca 0.18, Panama 0.12, Cape of Good Hope 0.12. The index is the
              weighted sum of the inverted transit deltas, scaled ×10 and clamped to ±100.
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
              This is a heuristic, not a forecast. Transit counts lead delivered cargo by two to six weeks, so the index
              is a statement about supply friction in that window — not a price target, and not a reason to trade on
              its own.
            </p>
          </section>
        </div>
      )}
    </InstrumentPage>
  );
}