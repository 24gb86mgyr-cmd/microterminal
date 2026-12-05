import React from "react";
import { fmtTime } from "@/lib/format";
import { hexToAscii } from "@/lib/lora";

// Newest packet first: time, size, link budget, payload hex and its ASCII.
export default function LoraPacketList({ packets }) {
  if (!packets.length) {
    return (
      <p className="mt-2 rounded-sm border border-border bg-secondary px-2.5 py-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
        No packets on file. Run <span className="text-foreground">LORA INIT</span> then{" "}
        <span className="text-foreground">LORA RX</span> in the terminal, or post a summary to deviceTelemetry with
        kind=lora.
      </p>
    );
  }

  return (
    <div className="mt-2 overflow-hidden rounded-sm border border-border">
      <div className="grid grid-cols-[62px_1fr_44px_46px_40px] gap-2 border-b border-border bg-secondary px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">
        <span>Time</span>
        <span>Payload</span>
        <span className="text-right">Len</span>
        <span className="text-right">RSSI</span>
        <span className="text-right">SNR</span>
      </div>
      <div className="divide-y divide-border/70">
        {packets.slice(0, 12).map((packet) => {
          const ascii = hexToAscii(packet.payload);
          return (
            <div
              key={packet.key}
              className="grid grid-cols-[62px_1fr_44px_46px_40px] items-baseline gap-2 px-2 py-1.5 hover:bg-secondary/60"
            >
              <span className="num text-[9.5px] text-muted-foreground">{fmtTime(packet.at)}</span>
              <span className="min-w-0">
                <span className="num block truncate text-[10px] text-foreground">
                  {packet.payload ? String(packet.payload) : "—"}
                </span>
                {ascii && (
                  <span className="num block truncate text-[9px] text-muted-foreground" title={ascii}>
                    {ascii}
                  </span>
                )}
              </span>
              <span className="num text-right text-[10px] text-muted-foreground">
                {typeof packet.len === "number" ? packet.len : "—"}
              </span>
              <span className="num text-right text-[10px] text-foreground">
                {typeof packet.rssi === "number" ? packet.rssi : "—"}
              </span>
              <span className="num text-right text-[10px] text-foreground">
                {typeof packet.snr === "number" ? packet.snr : "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}