import React from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";
import Sparkline from "@/components/market/Sparkline";
import { fmtPrice, fmtPct, fmtChange, fmtVolume } from "@/lib/format";

export default function QuoteTable({ quotes = [], pending = [], onRemove }) {
  const rows = [
    ...quotes,
    ...pending.map((symbol) => ({ symbol, missing: true })),
  ];

  if (!rows.length) {
    return (
      <div className="rounded-md border border-border bg-card px-4 py-10 text-center">
        <p className="text-[13px] text-muted-foreground">Your watchlist is empty. Add a ticker to start tracking.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-border">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border bg-card/60">
            <th className="px-4 py-2.5 text-left font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">Symbol</th>
            <th className="px-2 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">Last</th>
            <th className="hidden px-2 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground sm:table-cell">Chg</th>
            <th className="px-2 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">%</th>
            <th className="hidden px-2 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground lg:table-cell">Day range</th>
            <th className="hidden px-2 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground lg:table-cell">Vol</th>
            <th className="hidden px-4 py-2.5 text-right font-body text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground sm:table-cell">Trend</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => {
            if (q.missing) {
              return (
                <tr key={q.symbol} className="border-b border-border/60 bg-card last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="num text-[13px] text-foreground">{q.symbol}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">Awaiting quote</div>
                  </td>
                  <td colSpan={6} className="px-2 py-3 text-right num text-[12px] text-muted-foreground">—</td>
                  <td className="pr-2">
                    {onRemove && (
                      <button
                        onClick={() => onRemove(q.symbol)}
                        aria-label={`Remove ${q.symbol}`}
                        className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-down"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            }

            const up = (q.change || 0) >= 0;
            return (
              <tr key={q.symbol} className="group border-b border-border/60 bg-card transition-colors last:border-b-0 hover:bg-secondary">
                <td className="px-4 py-3">
                  <Link
                    to={`/fundamentals?symbol=${encodeURIComponent(q.symbol)}`}
                    className="num text-[13px] font-medium tracking-wide text-foreground hover:text-primary hover:underline"
                  >
                    {q.symbol}
                  </Link>
                  <div className="mt-0.5 max-w-[150px] truncate text-[11px] text-muted-foreground">{q.name}</div>
                </td>
                <td className="px-2 py-3 text-right num text-[13px] text-primary">{fmtPrice(q.price)}</td>
                <td className={`hidden px-2 py-3 text-right num text-[12px] sm:table-cell ${up ? "text-up" : "text-down"}`}>
                  {fmtChange(q.change)}
                </td>
                <td className="px-2 py-3 text-right">
                  <span className={`num inline-block rounded-sm px-1.5 py-0.5 text-[11px] ${up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>
                    {fmtPct(q.change_pct)}
                  </span>
                </td>
                <td className="hidden px-2 py-3 text-right num text-[11px] text-muted-foreground lg:table-cell">
                  {fmtPrice(q.day_low)} – {fmtPrice(q.day_high)}
                </td>
                <td className="hidden px-2 py-3 text-right num text-[11px] text-muted-foreground lg:table-cell">
                  {fmtVolume(q.volume)}
                </td>
                <td className="hidden px-4 py-3 sm:table-cell">
                  <div className="flex justify-end">
                    <Sparkline data={q.spark} positive={up} width={68} height={20} />
                  </div>
                </td>
                <td className="pr-2">
                  {onRemove && (
                    <button
                      onClick={() => onRemove(q.symbol)}
                      aria-label={`Remove ${q.symbol}`}
                      className="rounded-sm p-1 text-muted-foreground opacity-0 transition-all hover:text-down focus:opacity-100 group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}