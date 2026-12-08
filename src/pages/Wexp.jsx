import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import Readout from "@/components/instruments/Readout";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import ShellConsole from "@/components/wexp/ShellConsole";
import CommandCatalog from "@/components/wexp/CommandCatalog";
import ShellFirmwareCard from "@/components/wexp/ShellFirmwareCard";
import ProtocolTestBench from "@/components/wexp/ProtocolTestBench";
import PacketCapturePanel from "@/components/wexp/PacketCapturePanel";
import useDevice from "@/hooks/useDevice";
import useSaShell from "@/hooks/useSaShell";
import { fmtTime, isFresh } from "@/lib/format";
import { median, percentile, pingFeed, telemetryCurl } from "@/lib/instruments";

const PROBES = 3;

export default function Wexp() {
  const { device, loading } = useDevice();
  const shell = useSaShell({ device });
  const [samples, setSamples] = useState([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const runCheck = useCallback(async () => {
    if (!device?.device_key) return;
    setChecking(true);
    setError("");
    const results = [];
    for (let i = 0; i < PROBES; i += 1) {
      try {
        const { ms } = await pingFeed(device.device_key);
        results.push({ at: Date.now(), ms, ok: true });
      } catch (err) {
        results.push({ at: Date.now(), ms: null, ok: false });
      }
    }
    setSamples((prev) => [...results, ...prev].slice(0, 60));
    if (results.every((result) => !result.ok)) {
      setError("The feed did not answer. Publish the app, then check again.");
    }
    setChecking(false);
  }, [device]);

  useEffect(() => {
    if (device) runCheck();
  }, [device, runCheck]);

  const okSamples = samples.filter((sample) => sample.ok).map((sample) => sample.ms);
  const med = median(okSamples);
  const p95 = percentile(okSamples, 95);
  const online = isFresh(device?.last_seen, 90);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-48 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <InstrumentPage
      n="03"
      title="Wexp"
      subtitle="An ssh-style shell into the board: every mode and verb of the ESP32 Swiss Army Knife, plus the bridge it always keeps open."
      status={shell.serial.connected ? "USB SESSION" : online ? "C5 RELAY" : "NO LINK"}
      statusTone={shell.serial.connected || online ? "up" : "muted"}
    >
      <div className="space-y-6">
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <ShellConsole shell={shell} />
          <CommandCatalog onRun={shell.run} activeMode={shell.mode} />
        </div>

        <ProtocolTestBench shell={shell} />

        <PacketCapturePanel shell={shell} />

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <section className="overflow-hidden rounded-md border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <h2 className="label-xs">Recorded bridge health</h2>
                <button
                  onClick={runCheck}
                  disabled={checking}
                  className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
                  {checking ? "MEASURING" : "RUN CHECK"}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-px bg-border">
                {[
                  ["ONLINE CHECKS", String(okSamples.length)],
                  ["MEDIAN / PING", med === null ? "—" : `${Math.round(med)} ms`],
                  ["P95 / PING", p95 === null ? "—" : `${Math.round(p95)} ms`],
                ].map(([label, value]) => (
                  <div key={label} className="bg-card px-3 py-3">
                    <div className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground">{label}</div>
                    <div className="num mt-1 text-[17px] text-foreground">{value}</div>
                  </div>
                ))}
              </div>

              {error && <p className="border-t border-border px-3.5 py-2 text-[11px] text-down">{error}</p>}

              <div className="max-h-44 divide-y divide-border/70 overflow-auto border-t border-border">
                {samples.length === 0 && (
                  <p className="px-3.5 py-3 text-[11px] text-muted-foreground">No checks yet.</p>
                )}
                {samples.slice(0, 12).map((sample, index) => (
                  <div key={`${sample.at}-${index}`} className="flex items-center justify-between px-3.5 py-1.5">
                    <span className="num text-[10px] text-muted-foreground">{fmtTime(sample.at)}</span>
                    <span className={`num text-[11px] ${sample.ok ? "text-foreground" : "text-down"}`}>
                      {sample.ok ? `${sample.ms} ms` : "ERR"}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="overflow-hidden rounded-md border border-border bg-card">
              <div className="border-b border-border px-3.5 py-2.5">
                <h2 className="label-xs">Instrument bench</h2>
              </div>
              <Readout
                rows={[
                  { label: "Relay", value: `${window.location.host}/functions/deviceShell` },
                  { label: "Shell", value: shell.serial.connected ? "USB · direct" : "C5 bridge · queued" },
                  { label: "Cadence", value: `${device?.refresh_seconds || 15} s` },
                  { label: "Heartbeat", value: fmtTime(device?.last_seen) },
                  {
                    label: "Device key",
                    value: device?.device_key ? `••••${device.device_key.slice(-4)}` : "missing",
                    tone: device?.device_key ? undefined : "down",
                  },
                ]}
              />
            </section>
          </div>

          <aside className="space-y-6">
            <TelemetryCard
              title="Firmware-reported bridge"
              device={device}
              kind="wexp"
              fields={[
                { label: "Status", value: (data) => data.status || "—" },
                { label: "Round trip", value: (data) => (typeof data.rtt_ms === "number" ? `${data.rtt_ms} ms` : "—") },
                { label: "Target", value: (data) => data.target || "—" },
                { label: "Note", value: (data) => data.note || "—" },
              ]}
              emptyHint="No reading posted yet. The firmware can push its own bridge view — status, round trip, target — to the same endpoint the other instruments use."
              curl={telemetryCurl(device?.device_key, "wexp", { status: "ok", rtt_ms: 180, target: "10.0.0.92:2323" })}
            />
            <ShellFirmwareCard device={device} />
          </aside>
        </div>
      </div>
    </InstrumentPage>
  );
}