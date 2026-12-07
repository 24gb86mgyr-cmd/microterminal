import React from "react";
import { fmtPct, fmtPrice } from "@/lib/format";

const W = 100;
const H = 34;

// One ticker's line: the day's shape (seeded from the feed's 5-minute closes)
// extended by the live ticks the panel appends every few seconds.
export default function ChartCell({ symbol, points = [], quote }) {
  const last = points.length ? points[points.length - 1].price : quote?.price;
  const first = points.length ? points[0].price : null;
  const pct =
    typeof quote?.change_pct === "number"
      ? quote.change_pct
      : first && typeof last === "number"
      ? ((last - first) / first) * 100
      : null;
  const up = (pct ?? 0) >= 0;
  const stroke = up ? "hsl(var(--up))" : "hsl(var(--down))";
  const gradientId = `lc-${symbol.replace(/[^A-Za-z0-9]/g, "")}-${up ? "u" : "d"}`;

  const prices = points.map((p) => p.price);
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const range = max - min || 1;
  const t0 = points.length ? points[0].t : 0;
  const span = points.length ? points[points.length - 1].t - t0 || 1 : 1;

  const line = points
    .map((p) => {
      const x = 1 + ((p.t - t0) / span) * (W - 2);
      const y = H - 1 - ((p.price - min) / range) * (H - 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  // The previous close, when the line's own range includes it, is the honest
  // reference for up or down on the day.
  const prev = quote?.previous_close;
  const prevY =
    typeof prev === "number" && prev >= min && prev <= max
      ? H - 1 - ((prev - min) / range) * (H - 2)
      : null;

  return (
    <div className="bg-card px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="num text-[11px] font-medium tracking-[0.04em] text-foreground">{symbol}</span>
        <span className={`num text-[10.5px] ${up ? "text-up" : "text-down"}`}>{pct === null ? "—" : fmtPct(pct)}</span>
      </div>
      <div className="num mt-1 text-[17px] leading-none text-foreground">{fmtPrice(last)}</div>

      {points.length < 2 ? (
        <div className="num mt-2 flex h-[34px] items-center text-[10px] text-muted-foreground">collecting ticks…</div>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="mt-2 h-[34px] w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          {prevY !== null && (
            <line
              x1="0"
              y1={prevY}
              x2={W}
              y2={prevY}
              stroke="hsl(var(--muted-foreground))"
              strokeWidth="0.5"
              strokeDasharray="2 2"
              opacity="0.5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <polygon points={`0,${H} ${line} ${W},${H}`} fill={`url(#${gradientId})`} />
          <polyline
            points={line}
            fill="none"
            stroke={stroke}
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      <div className="num mt-1 flex justify-between text-[9px] text-muted-foreground">
        <span>{points.length ? `${min.toFixed(2)} – ${max.toFixed(2)}` : "—"}</span>
        <span>{points.length ? `${points.length} ticks` : "waiting"}</span>
      </div>
    </div>
  );
}