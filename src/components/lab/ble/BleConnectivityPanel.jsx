import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Bluetooth } from "lucide-react";
import { fmtTime } from "@/lib/format";
import { pairingsOf } from "@/lib/ble";
import BlePairingRow from "@/components/lab/ble/BlePairingRow";

export default function BleConnectivityPanel({ device }) {
  const [reading, setReading] = useState((device && device.telemetry && device.telemetry.ble) || null);

  useEffect(() => {
    setReading((device && device.telemetry && device.telemetry.ble) || null);
  }, [device && device.telemetry && device.telemetry.ble && device.telemetry.ble.at]);

  useEffect(() => {
    const unsubscribe = base44.entities.Device.subscribe((event) => {
      if (event.type !== "update" && event.type !== "create") return;
      const id = event.id || (event.data && event.data.id);
      if (device && device.id && id && id !== device.id) return;
      const next = event.data && event.data.telemetry && event.data.telemetry.ble;
      if (next) setReading(next);
    });
    return unsubscribe;
  }, [device && device.id]);

  const pairings = useMemo(() => pairingsOf(reading), [reading]);
  const connected = pairings.filter((row) => row.status === "connected").length;
  const levels = pairings.map((row) => row.battery).filter((level) => level !== null);
  const lowest = levels.length ? Math.min(...levels) : null;
  const low = pairings.filter((row) => row.battery !== null && row.battery <= 20);

  const stats = [
    { label: "Pairings", value: String(pairings.length) },
    { label: "Connected", value: String(connected), tone: connected ? "text-up" : "text-foreground" },
    {
      label: "Lowest battery",
      value: lowest === null ? "—" : `${lowest}%`,
      tone: lowest !== null && lowest <= 20 ? "text-down" : "text-foreground",
    },
  ];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Bluetooth className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">BLE connectivity</span>
          <span className="label-xs hidden sm:inline">NimBLE · C5 bridge</span>
        </div>
        <span
          className={`flex shrink-0 items-center gap-1.5 rounded-sm border bg-card px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
            connected ? "border-up/40 text-up" : "border-border text-muted-foreground"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-up" : "bg-muted-foreground/60"}`} />
          {connected ? `${connected} linked` : pairings.length ? "paired · idle" : "no table"}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-sm border border-border bg-secondary px-2 py-1.5">
            <div className="label-xs">{stat.label}</div>
            <div className={`num mt-0.5 text-[12px] ${stat.tone || "text-foreground"}`}>{stat.value}</div>
          </div>
        ))}
      </div>

      {low.length > 0 && (
        <p className="mt-1.5 rounded-sm border border-down/30 bg-down/10 px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-down">
          Replace soon — {low.map((row) => `${row.name} ${row.battery}%`).join(" · ")}
        </p>
      )}

      {pairings.length === 0 ? (
        <p className="mt-2 rounded-sm border border-border bg-secondary px-2.5 py-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
          No pairings on file. Post the table from the bridge with kind=ble:
          <span className="mt-1 block text-foreground">
            payload.pairings = [{"{"} name, addr, rssi, battery, connected {"}"}]
          </span>
        </p>
      ) : (
        <div className="mt-2 overflow-hidden rounded-sm border border-border">
          <div className="divide-y divide-border/70">
            {pairings.map((pairing) => (
              <BlePairingRow key={pairing.key} pairing={pairing} />
            ))}
          </div>
        </div>
      )}

      <p className="mt-1.5 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
        name · address · link · signal · battery · last seen
        {reading ? ` · read ${fmtTime(reading.at)}` : " · awaiting a reading"}
      </p>
    </section>
  );
}