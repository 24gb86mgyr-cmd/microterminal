import React from "react";
import Sparkline from "@/components/market/Sparkline";
import { fmtPrice, fmtPct } from "@/lib/format";

const LABELS = {
  "^GSPC": "S&P 500",
  "^IXIC": "Nasdaq",
  "^DJI": "Dow 30",
  "^RUT": "Russell 2K",
  "^VIX": "VIX",
  "^TNX": "10Y Yield",
};

export default function IndexStrip({ indices = [] }) {
  if (!indices.length) {
    return (
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-card px-3.5 py-3">
            <div className="h-2 w-16 animate-pulse rounded-sm bg-secondary" />
            <div className="mt-3 h-4 w-20 animate-pulse rounded-sm bg-secondary" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
      {indices.map((idx) => {
        const up = (idx.change || 0) >= 0;
        return (
          <div key={idx.symbol} className="group bg-card px-3.5 py-3 transition-colors hover:bg-secondary">
            <div className="flex items-baseline justify-between gap-1">
              <span className="label-xs truncate">{LABELS[idx.symbol] || idx.symbol}</span>
              <span className="num text-[9px] text-muted-foreground/60">{idx.symbol}</span>
            </div>
            <div className="mt-1.5 flex items-end justify-between gap-2">
              <div>
                <div className="num text-[17px] leading-none text-foreground">{fmtPrice(idx.price)}</div>
                <div className={`num mt-1 flex items-center gap-1 text-[11px] ${up ? "text-up" : "text-down"}`}>
                  <span className={`h-1 w-1 rounded-full ${up ? "bg-up" : "bg-down"}`} />
                  {fmtPct(idx.change_pct)}
                </div>
              </div>
              <Sparkline data={idx.spark} positive={up} width={58} height={22} />
            </div>
          </div>
        );
      })}
    </div>
  );
}