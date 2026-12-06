import React from "react";
import { Radio } from "lucide-react";
import { fmtTime } from "@/lib/format";

export default function BridgeRail({ device }) {
  const wexp = device?.telemetry?.wexp;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-border bg-card px-3.5 py-2">
      <span className="flex items-center gap-1.5">
        <Radio className="h-3.5 w-3.5 text-primary" />
        <span className="label-xs">C5 bridge</span>
      </span>
      <span className="flex items-center gap-1.5 border border-up/40 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-up">
        <span className="h-1.5 w-1.5 rounded-full bg-up" />
        always on
      </span>
      <span className="num text-[10px] text-muted-foreground">relay /functions/deviceShell · poll 2.5 s</span>
      <span className="hidden num text-[10px] text-muted-foreground sm:inline">a mode change never drops it</span>
      <span className="ml-auto num text-[10px] text-muted-foreground">
        {wexp?.data?.target || device?.host || "10.0.0.92"} · {fmtTime(device?.last_seen)}
      </span>
    </div>
  );
}