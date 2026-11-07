import React from "react";
import { fmtPrice } from "@/lib/format";

const FORMATTERS = {
  ratio: (v) => v.toFixed(2),
  pct: (v) => `${v.toFixed(2)}%`,
  price: (v) => fmtPrice(v),
  millions: (v) => `${v.toFixed(2)}M`,
};

export default function MetricGroup({ group }) {
  return (
    <section className="border border-border bg-card">
      <h2 className="title-hand border-b border-border px-3.5 py-2.5">{group.title}</h2>
      <div className="divide-y divide-border/60">
        {group.metrics.map((metric) => {
          const format = FORMATTERS[metric.format] || FORMATTERS.ratio;
          return (
            <div key={metric.label} className="flex items-baseline justify-between gap-3 px-3.5 py-2">
              <span className="font-body text-[12px] text-muted-foreground">{metric.label}</span>
              <span className="num shrink-0 text-[12.5px] text-primary">{format(metric.value)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}