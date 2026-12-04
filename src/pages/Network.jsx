import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import Readout from "@/components/instruments/Readout";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { fmtTime, fmtUptime, isFresh } from "@/lib/format";
import { median, percentile, pingFeed, telemetryCurl } from "@/lib/instruments";

export default function Network() {
  const { device, loading } = useDevice();
  const [probes, setProbes] = useState([]);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");

  async function runTest() {
    if (!device?.device_key) return;
    setTesting(true);
    setError("");
    const results = [];
    for (let i = 0; i < 3; i += 1) {
      try {
        const { ms } = await pingFeed(device.device_key);
        results.push(ms);
      } catch (err) {
        /* counted as a miss below */
      }
    }
    setProbes((prev) => [...results, ...prev].slice(0, 30));
    if (!results.length) setError("The feed did not answer. Publish the app, then test again.");
    setTesting(false);
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-40 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  const online = isFresh(device?.last_seen, 90);
  const reachable = probes.length > 0;

  return (
    <InstrumentPage
      n="02"
      title="Network"
      subtitle="What the device rides on: feed reachability from here, poll cadence, and the last radio reading it posted."
      status={online ? "LINK UP" : "SILENT"}
      statusTone={online ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <h2 className="label-xs">Feed reachability</h2>
              <button
                onClick={runTest}
                disabled={testing}
                className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${testing ? "animate-spin" : ""}`} />
                {testing ? "TESTING" : "TEST LINK"}
              </button>
            </div>
            <Readout
              rows={[
                {
                  label: "State",
                  value: reachable ? "Answering" : "Not tested",
                  tone: reachable ? "up" : undefined,
                },
                { label: "Feed host", value: window.location.host },
                { label: "Median round trip", value: probes.length ? `${Math.round(median(probes))} ms` : "—" },
                { label: "P95 round trip", value: probes.length ? `${Math.round(percentile(probes, 95))} ms` : "—" },
                { label: "Samples this session", value: String(probes.length) },
                { label: "Poll interval", value: `${device?.refresh_seconds || 15} s` },
                { label: "Last ping", value: fmtTime(device?.last_seen) },
                {
                  label: "Device key",
                  value: device?.device_key ? `••••${device.device_key.slice(-4)}` : "missing",
                  tone: device?.device_key ? undefined : "down",
                },
              ]}
            />
            {error && <p className="border-t border-border px-3.5 py-2 text-[11px] text-down">{error}</p>}
          </section>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The test asks the same endpoint the Cardputer polls, so a green state means the path from a browser to the
            app works. A device that is silent here but reachable on its own access point is usually off the network —
            check its last ping above.
          </p>
        </div>

        <aside className="space-y-6">
          <TelemetryCard
            title="Radio reading"
            device={device}
            kind="network"
            fields={[
              { label: "SSID", value: (data) => data.ssid || "—" },
              { label: "Device IP", value: (data) => data.ip || "—" },
              { label: "Gateway", value: (data) => data.gateway || "—" },
              {
                label: "Signal",
                value: (data) => (typeof data.rssi === "number" ? `${data.rssi} dBm` : "—"),
                tone: "primary",
              },
              { label: "Uptime", value: (data) => fmtUptime(data.uptime_s) },
            ]}
            emptyHint="No radio reading posted yet. Point the firmware at the telemetry endpoint and the last SSID, IP and signal strength land here."
            curl={telemetryCurl(device?.device_key, "network", {
              ssid: "NightHeron-AP",
              ip: "10.0.0.92",
              gateway: "10.0.0.1",
              rssi: -54,
              uptime_s: 5400,
            })}
          />
        </aside>
      </div>
    </InstrumentPage>
  );
}