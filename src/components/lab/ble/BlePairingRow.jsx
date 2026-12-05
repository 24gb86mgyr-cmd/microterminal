import React from "react";
import { ageLabel, signalLabel } from "@/lib/ble";
import BleBatteryBar from "@/components/lab/ble/BleBatteryBar";

const STATUS = {
  connected: "border-up/40 text-up",
  paired: "border-border text-muted-foreground",
  advertised: "border-border text-muted-foreground",
};

const DOTS = {
  connected: "bg-up",
  paired: "bg-muted-foreground/60",
  advertised: "bg-muted-foreground/40",
};

export default function BlePairingRow({ pairing }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5 hover:bg-secondary/60">
      <div className="min-w-0 flex-1">
        <div className="num truncate text-[11px] text-foreground">{pairing.name}</div>
        <div className="num truncate text-[9px] text-muted-foreground">{pairing.addr}</div>
      </div>

      <span
        className={`flex shrink-0 items-center gap-1.5 rounded-sm border bg-card px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] ${
          STATUS[pairing.status]
        }`}
      >
        <span className={`h-1 w-1 rounded-full ${DOTS[pairing.status]}`} />
        {pairing.status}
      </span>

      <span className="num w-[70px] shrink-0 text-right text-[10px] text-foreground">
        {pairing.rssi === null ? "—" : `${pairing.rssi} dBm`}
        <span className="ml-1 text-[8.5px] uppercase tracking-[0.08em] text-muted-foreground">
          {signalLabel(pairing.rssi)}
        </span>
      </span>

      <div className="w-[86px] shrink-0">
        <BleBatteryBar level={pairing.battery} />
      </div>

      <span className="num w-[38px] shrink-0 text-right text-[9px] text-muted-foreground">
        {ageLabel(pairing.lastSeen)}
      </span>
    </div>
  );
}