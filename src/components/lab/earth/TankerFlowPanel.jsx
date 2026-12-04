import React from "react";
import { RefreshCw, Ship } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, XAxis, YAxis } from "recharts";

const TONE = {
  up: "text-up",
  down: "text-down",
  flat: "text-muted-foreground",
};

const BAR = {
  up: "bg-up",
  down: "bg-down",
  flat: "bg-muted-foreground/50",
};

const SHORT = {
  "Strait of Hormuz": "HORMUZ",
  "Bab el-Mandeb": "BAB",
  "Suez Canal": "SUEZ",
  "Malacca Strait": "MALACCA",
  "Panama Canal": "PANAMA",
  "Cape of Good Hope": "CAPE",
};

const chartData = (rows) =>
  rows
    .filter((row) => typeof row.avg7 === "number" && typeof row.avg28 === "number")
    .map((row) => ({ short: SHORT[row.label] || row.label, avg7: row.avg7, avg28: row.avg28 }));

export default function TankerFlowPanel({ flow, pressure, loading, error, onRefresh }) {
  const rows = pressure ? pressure.contributions : [];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Ship className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">Tanker flow</span>
          <span className="label-xs hidden sm:inline">chokepoint transits</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="keycap flex shrink-0 items-center gap-1 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          AIS
        </button>
      </div>

      {error && <p className="mt-3 font-mono text-[10px] text-down">{error}</p>}

      {!error && !pressure && (
        <div className="mt-3 space-y-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-5 animate-pulse rounded-sm bg-secondary" />
          ))}
        </div>
      )}

      {pressure && (
        <>
          <div className="mt-3 flex items-end gap-3 border-t border-border pt-3">
            <div>
              <div className={`num text-[30px] font-semibold leading-none ${TONE[pressure.tone]}`}>
                {pressure.index > 0 ? `+${pressure.index}` : pressure.index}
              </div>
              <div className="label-xs mt-1">supply pressure</div>
            </div>
            <div className="min-w-0 pb-0.5">
              <div className="font-heading text-[12px] font-semibold uppercase tracking-[0.06em] text-foreground">
                {pressure.label}
              </div>
              <div className="num mt-0.5 text-[10px] text-muted-foreground">
                coverage {pressure.coverage}% · as of {flow?.as_of || "—"}
              </div>
            </div>
          </div>

          <div className="mt-3 h-[150px] w-full border-t border-border pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData(rows)} margin={{ top: 4, right: 4, bottom: 0, left: -22 }}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="short"
                  tick={{ fontSize: 8, fontFamily: "var(--font-mono)", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  tick={{ fontSize: 8.5, fontFamily: "var(--font-mono)", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Bar dataKey="avg28" fill="hsl(var(--muted-foreground))" fillOpacity={0.28} barSize={10} isAnimationActive={false} />
                <Bar dataKey="avg7" fill="hsl(var(--primary))" barSize={10} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-muted-foreground/30" /> 28d baseline
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-3 rounded-sm bg-primary" /> last 7d
            </span>
            <span>daily tanker transits</span>
          </div>

          <div className="mt-2 space-y-1.5">
            {rows.length === 0 && (
              <p className="font-mono text-[10px] text-muted-foreground">
                No chokepoint rows matched in the latest PortWatch pull.
              </p>
            )}
            {rows.map((row) => {
              const width = Math.min(100, Math.abs(row.contribution) * 6);
              return (
                <div key={row.label} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-foreground">
                      {row.label}
                    </span>
                    <span className={`num shrink-0 text-[10px] ${row.pull > 0 ? "text-up" : "text-down"}`}>
                      {row.delta > 0 ? "+" : ""}
                      {row.delta}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-secondary">
                      <div
                        className={`h-full ${row.pull > 0 ? BAR.up : BAR.down}`}
                        style={{ width: `${Math.max(2, width)}%` }}
                      />
                    </div>
                    <span className="num w-[52px] shrink-0 text-right text-[9px] text-muted-foreground">
                      {row.avg7 ?? "—"} / {row.avg28 ?? "—"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-3 border-t border-border pt-2 font-mono text-[9px] leading-relaxed uppercase tracking-[0.08em] text-muted-foreground">
            Mean daily tanker transit calls, 7-day vs 28-day baseline · IMF PortWatch, AIS-derived ·{" "}
            {flow?.rows?.length || 0} ports in pull
          </p>
        </>
      )}
    </section>
  );
}