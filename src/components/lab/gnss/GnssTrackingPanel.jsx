import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { ExternalLink, Satellite } from "lucide-react";
import { fmtTime } from "@/lib/format";
import {
  ageSeconds,
  appendGnssLog,
  fixState,
  fmtAge,
  hasFix,
  logFromReading,
  mapUrl,
  readGnssLog,
  trackOf,
} from "@/lib/gnss";
import GnssSignalBar from "@/components/lab/gnss/GnssSignalBar";
import GnssTrackList from "@/components/lab/gnss/GnssTrackList";

export default function GnssTrackingPanel({ device }) {
  const [reading, setReading] = useState((device && device.telemetry && device.telemetry.gnss) || null);
  const [history, setHistory] = useState(readGnssLog);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setReading((device && device.telemetry && device.telemetry.gnss) || null);
  }, [device && device.telemetry && device.telemetry.gnss && device.telemetry.gnss.at]);

  useEffect(() => {
    const unsubscribe = base44.entities.Device.subscribe((event) => {
      if (event.type !== "update" && event.type !== "create") return;
      const id = event.id || (event.data && event.data.id);
      if (device && device.id && id && id !== device.id) return;
      const next = event.data && event.data.telemetry && event.data.telemetry.gnss;
      if (next) setReading(next);
    });
    return unsubscribe;
  }, [device && device.id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const row = logFromReading(reading);
    if (!row) return;
    setHistory((prev) => (prev[0] && prev[0].at === row.at ? prev : appendGnssLog(row)));
  }, [reading]);

  const data = (reading && reading.data) || {};
  const rows = useMemo(() => trackOf(reading, history), [reading, history]);
  const stamp = (reading && reading.at) || (rows[0] && rows[0].at);
  const age = ageSeconds(stamp, now);
  const live = age !== null && age < 90;
  const fix = hasFix(data);
  const url = mapUrl(data);

  const stats = [
    { label: "Fix", value: fixState(data) },
    { label: "Satellites", value: typeof data.sats === "number" ? String(data.sats) : "—" },
    { label: "Altitude", value: typeof data.alt_m === "number" ? `${data.alt_m.toFixed(1)} m` : "—" },
    { label: "Speed", value: typeof data.speed_kn === "number" ? `${data.speed_kn.toFixed(1)} kn` : "—" },
  ];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Satellite className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">GNSS · NMEA 0183</span>
          <span className="label-xs hidden truncate sm:inline">
            {typeof data.hdop === "number" ? `HDOP ${data.hdop.toFixed(1)}` : "UART probe"}
            {typeof data.sats === "number" ? ` · ${data.sats} sats` : ""}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="num font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
            {age === null ? "no read" : `${fmtAge(age)} ago`}
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-sm border bg-card px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
              live && fix ? "border-up/40 text-up" : "border-border text-muted-foreground"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${live && fix ? "bg-up" : "bg-muted-foreground/60"}`} />
            {live ? fixState(data) : "STALE"}
          </span>
        </div>
      </div>

      <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-[1.1fr_1fr]">
        <div className="screen min-w-0 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">
              Position · WGS84
            </span>
            <span
              className={`font-mono text-[9px] uppercase tracking-[0.12em] ${
                fix ? "text-up" : "text-screen-muted"
              }`}
            >
              {fixState(data)}
            </span>
          </div>

          <div className="num mt-1.5 text-[17px] leading-tight text-screen-foreground">
            {fix ? `${data.lat.toFixed(6)}°` : "—.——————°"}
          </div>
          <div className="num text-[17px] leading-tight text-screen-foreground">
            {fix ? `${data.lon.toFixed(6)}°` : "—.——————°"}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-screen-muted/25 pt-1.5 num text-[9.5px] text-screen-muted">
            <span>ALT {typeof data.alt_m === "number" ? `${data.alt_m.toFixed(1)} m` : "—"}</span>
            <span>SPD {typeof data.speed_kn === "number" ? `${data.speed_kn.toFixed(1)} kn` : "—"}</span>
            <span className="truncate">UTC {data.utc || "—"}</span>
          </div>

          <div className="mt-1.5">
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-screen-foreground/80 transition-colors hover:text-primary"
              >
                Open on map
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ) : (
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">
                Awaiting first fix
              </span>
            )}
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-1.5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-sm border border-border bg-secondary px-2 py-1.5">
              <div className="label-xs">{stat.label}</div>
              <div className="num mt-0.5 text-[12px] text-foreground">{stat.value}</div>
            </div>
          ))}
          <div className="col-span-2">
            <GnssSignalBar data={data} />
          </div>
        </div>
      </div>

      <GnssTrackList rows={rows} />

      <p className="mt-1.5 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
        UART · NMEA 0183 · receiver UTC, never the browser clock · updates live from deviceTelemetry
        {stamp ? ` · read ${fmtTime(stamp)}` : ""}
      </p>
    </section>
  );
}