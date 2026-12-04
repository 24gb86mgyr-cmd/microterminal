import React from "react";
import Readout from "@/components/instruments/Readout";
import { C5_BRIDGE } from "@/lib/protocols";
import { fmtTime, fmtUptime, isFresh } from "@/lib/format";

// The C5 is the always-on half of the pair: it owns Wi-Fi, BLE and 802.15.4, and
// the S3 keeps the screen. A dark card means the bridge is down, not the market.
export default function C5BridgeCard({ device }) {
  const reading = device?.telemetry?.c5;
  const data = (reading && reading.data) || {};
  const online = Boolean(reading) && isFresh(reading.at, 180);

  const rows = [
    { label: "State", value: data.state || "—", tone: online ? "up" : "muted" },
    { label: "Band", value: data.band || "—" },
    { label: "Channel", value: typeof data.channel === "number" ? String(data.channel) : "—" },
    { label: "Address", value: data.ip || "—" },
    { label: "RSSI", value: typeof data.rssi === "number" ? `${data.rssi} dBm` : "—" },
    { label: "Uptime", value: fmtUptime(data.uptime_s) },
    {
      label: "Heap",
      value: typeof data.heap_free === "number" ? `${Math.round(data.heap_free / 1024)} KiB` : "—",
    },
    { label: "BLE host", value: data.ble ? "NimBLE up" : "down", tone: data.ble ? "up" : "muted" },
    {
      label: "802.15.4",
      value: data.ieee802154 ? "radio up" : "down",
      tone: data.ieee802154 ? "up" : "muted",
    },
    { label: "S3 link", value: data.s3_link || "—" },
    { label: "Firmware", value: data.fw || "—" },
  ];

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">C5 bridge — always on</h2>
        <span
          className={`num flex items-center gap-1.5 text-[10px] ${online ? "text-up" : "text-muted-foreground"}`}
        >
          <span className={`h-1.5 w-1.5 ${online ? "bg-up" : "bg-muted-foreground/60"}`} />
          {online ? `ONLINE · ${fmtTime(reading.at)}` : reading ? `STALE · ${fmtTime(reading.at)}` : "NO READING"}
        </span>
      </div>

      {reading ? (
        <Readout rows={rows} />
      ) : (
        <div className="px-3.5 py-3">
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            The C5 has not posted yet. It is the Wi-Fi, BLE and 802.15.4 half of the pair — the S3 relays its
            diagnostics over UART, so <span className="num text-foreground">C5 INFO</span> in the Lab is the other way to
            see it.
          </p>
        </div>
      )}

      <div className="border-t border-border/70 px-3.5 py-2.5">
        <div className="num text-[10px] leading-relaxed text-muted-foreground">{C5_BRIDGE.ingest}</div>
        <ul className="mt-1.5 space-y-1 text-[10.5px] leading-relaxed text-muted-foreground">
          {C5_BRIDGE.capabilities.slice(0, 3).map((line) => (
            <li key={line} className="flex gap-1.5">
              <span className="text-primary">·</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}