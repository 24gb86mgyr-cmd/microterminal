import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Radio } from "lucide-react";
import { fmtTime } from "@/lib/format";
import {
  ageSeconds,
  appendLoraLog,
  fmtAge,
  loraState,
  packetsOf,
  radioLine,
  readLoraLog,
} from "@/lib/lora";
import LoraSparkline from "@/components/lab/lora/LoraSparkline";
import LoraPacketList from "@/components/lab/lora/LoraPacketList";

export default function LoraFlowPanel({ device }) {
  const [reading, setReading] = useState((device && device.telemetry && device.telemetry.lora) || null);
  const [history, setHistory] = useState(readLoraLog);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setReading((device && device.telemetry && device.telemetry.lora) || null);
  }, [device && device.telemetry && device.telemetry.lora && device.telemetry.lora.at]);

  useEffect(() => {
    const unsubscribe = base44.entities.Device.subscribe((event) => {
      if (event.type !== "update" && event.type !== "create") return;
      const id = event.id || (event.data && event.data.id);
      if (device && device.id && id && id !== device.id) return;
      const next = event.data && event.data.telemetry && event.data.telemetry.lora;
      if (next) setReading(next);
    });
    return unsubscribe;
  }, [device && device.id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!reading || !reading.at) return;
    setHistory((prev) => (prev[0] && prev[0].at === reading.at ? prev : appendLoraLog({ ...(reading.data || {}), at: reading.at })));
  }, [reading]);

  const data = (reading && reading.data) || {};
  const packets = useMemo(() => packetsOf(reading, history), [reading, history]);
  const last = packets[0] || {};
  const stamp = (reading && reading.at) || last.at;
  const state = loraState(reading ? data : null);
  const age = ageSeconds(stamp, now);
  const live = age !== null && age < 90;

  const stats = [
    { label: "RSSI", value: typeof last.rssi === "number" ? `${last.rssi} dBm` : "—" },
    { label: "SNR", value: typeof last.snr === "number" ? `${last.snr} dB` : "—" },
    { label: "Length", value: typeof last.len === "number" ? `${last.len} B` : "—" },
    { label: "Last packet", value: age === null ? "—" : `${fmtAge(age)} ago` },
  ];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Radio className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">LoRa · SX1262</span>
          <span className="label-xs hidden truncate sm:inline">{radioLine(data)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="num font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
            {packets.length} pkt
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-sm border bg-card px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
              live ? "border-up/40 text-up" : "border-border text-muted-foreground"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-up" : "bg-muted-foreground/60"}`} />
            {state}
          </span>
        </div>
      </div>

      <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-[1.1fr_1fr]">
        <div className="grid grid-cols-2 gap-1.5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-sm border border-border bg-secondary px-2 py-1.5">
              <div className="label-xs">{stat.label}</div>
              <div className="num mt-0.5 text-[12px] text-foreground">{stat.value}</div>
            </div>
          ))}
        </div>
        <LoraSparkline packets={packets} />
      </div>

      <LoraPacketList packets={packets} />

      <p className="mt-1.5 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
        915 MHz ISM · receive-only bench · updates live from deviceTelemetry
        {stamp ? ` · read ${fmtTime(stamp)}` : ""}
      </p>
    </section>
  );
}