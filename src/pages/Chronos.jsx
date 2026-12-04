import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import Readout from "@/components/instruments/Readout";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { fmtTime, fmtUptime } from "@/lib/format";
import { pingFeed, telemetryCurl } from "@/lib/instruments";

export default function Chronos() {
  const { device, loading } = useDevice();
  const [now, setNow] = useState(Date.now());
  const [sync, setSync] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  async function syncClock() {
    if (!device?.device_key) return;
    setSyncing(true);
    setError("");
    try {
      const { ms, data } = await pingFeed(device.device_key);
      const feedEpoch = Number(data?.t);
      if (!Number.isFinite(feedEpoch)) throw new Error("no clock in the payload");
      const halfTrip = ms / 2;
      const offset = Math.round(feedEpoch * 1000 + halfTrip - Date.now());
      setSync({ offset, at: Date.now(), ms });
    } catch (err) {
      setError("The feed did not answer, so the clock could not be compared.");
    } finally {
      setSyncing(false);
    }
  }

  const local = new Date(now);
  const utc = new Date(now).toISOString().slice(11, 19);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-36 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <InstrumentPage
      n="12"
      title="Chronos"
      subtitle="Clock discipline: the desk clock, the feed's clock, and the board's boot-relative CHRONOS counter."
      status={sync ? `${sync.offset >= 0 ? "+" : ""}${sync.offset} ms` : "UNSYNCED"}
      statusTone={sync ? (Math.abs(sync.offset) < 1500 ? "up" : "down") : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <h2 className="label-xs">Desk clock</h2>
              <button
                onClick={syncClock}
                disabled={syncing}
                className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "SYNCING" : "SYNC TO FEED"}
              </button>
            </div>
            <div className="px-3.5 py-4">
              <div className="num text-[34px] leading-none text-primary phosphor">
                {local.toLocaleTimeString("en-US", { hour12: false })}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {local.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} ·{" "}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}
              </div>
            </div>
            <Readout
              rows={[
                { label: "UTC", value: `${utc} Z` },
                { label: "Feed offset", value: sync ? `${sync.offset >= 0 ? "+" : ""}${sync.offset} ms` : "—" },
                { label: "Last sync", value: sync ? fmtTime(sync.at) : "—" },
                { label: "Round trip", value: sync ? `${sync.ms} ms` : "—" },
              ]}
            />
            {error && <p className="border-t border-border px-3.5 py-2 text-[11px] text-down">{error}</p>}
          </section>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The offset compares the feed's own timestamp with this browser's clock, corrected by half the round trip.
            Anything under a second and a half reads green; a larger number means one of the two clocks is drifting.
            CHRONOS is a separate measurement: the board counts microseconds from boot and times the last C5 frame —
            neither is UTC nor exchange latency.
          </p>
        </div>

        <aside className="space-y-6">
          <TelemetryCard
            title="Device clock"
            device={device}
            kind="chronos"
            fields={[
              {
                label: "Boot clock",
                value: (data) =>
                  typeof data.monotonic_us === "number" ? fmtUptime(Math.floor(data.monotonic_us / 1e6)) : "—",
                tone: "primary",
              },
              { label: "Uptime", value: (data) => fmtUptime(data.uptime_s) },
              {
                label: "C5 last frame",
                value: (data) => (typeof data.c5_last_ms === "number" ? `${data.c5_last_ms} ms` : "—"),
              },
              { label: "C5 frame", value: (data) => data.c5_frame || "—" },
              {
                label: "Reported epoch",
                value: (data) =>
                  typeof data.epoch === "number"
                    ? new Date(data.epoch * 1000).toLocaleTimeString("en-US", { hour12: false })
                    : "—",
              },
            ]}
            emptyHint="No clock reading posted yet. The board reports boot-relative microseconds, uptime and the last C5 frame timing."
            curl={telemetryCurl(device?.device_key, "chronos", {
              monotonic_us: 123456789,
              uptime_s: 123,
              c5_last_ms: 41,
              c5_frame: "COMPLETE",
            })}
          />
        </aside>
      </div>
    </InstrumentPage>
  );
}