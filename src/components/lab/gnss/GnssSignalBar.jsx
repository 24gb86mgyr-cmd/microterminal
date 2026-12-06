import React from "react";
import { hdopQuality, signalLevel } from "@/lib/gnss";

const TONE = {
  4: "bg-up",
  3: "bg-up",
  2: "bg-primary",
  1: "bg-down",
};

export default function GnssSignalBar({ data }) {
  const level = signalLevel(data);
  const quality = hdopQuality(data);

  return (
    <div className="rounded-sm border border-border bg-secondary px-2 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="label-xs">Signal · HDOP</span>
        <span className="num text-[10px] text-foreground">
          {typeof data.hdop === "number" ? data.hdop.toFixed(1) : "—"}
        </span>
      </div>

      <div className="mt-1 flex items-end gap-0.5">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`w-full rounded-sm ${step <= level ? TONE[level] : "bg-border"}`}
            style={{ height: `${5 + step * 3}px` }}
          />
        ))}
      </div>

      <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.1em]">
        <span className={quality ? "text-foreground" : "text-muted-foreground"}>{quality || "NO FIX"}</span>
        <span className="text-muted-foreground">
          {typeof data.sats === "number" ? `${data.sats} sats` : "—"}
        </span>
      </div>
    </div>
  );
}