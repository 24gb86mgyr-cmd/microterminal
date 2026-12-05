import React from "react";

// RSSI trend over the packets on file. One polyline, no axes: the numbers sit
// beside it in the panel.
export default function LoraSparkline({ packets }) {
  const values = (packets || []).map((packet) => packet.rssi).filter((value) => typeof value === "number");

  if (values.length < 2) {
    return (
      <div className="flex h-[46px] items-center justify-center rounded-sm border border-border bg-secondary font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
        need two packets for a trend
      </div>
    );
  }

  const series = values.slice(0, 12).reverse();
  const low = Math.min(...series);
  const high = Math.max(...series);
  const span = high - low || 1;
  const points = series
    .map((value, i) => {
      const x = (i / (series.length - 1)) * 100;
      const y = 30 - ((value - low) / span) * 26 - 2;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <div className="rounded-sm border border-border bg-secondary px-2 py-1.5">
      <div className="flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">
        <span>RSSI trend</span>
        <span className="num">
          {high} / {low} dBm
        </span>
      </div>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-1 h-[28px] w-full" aria-hidden="true">
        <polyline
          points={points}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="1.4"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}