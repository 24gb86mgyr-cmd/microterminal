import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import ProtocolCard from "@/components/instruments/ProtocolCard";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import BleDirectLink from "@/components/instruments/BleDirectLink";
import C5RelayPanel from "@/components/ble/C5RelayPanel";
import C5SketchCard from "@/components/ble/C5SketchCard";
import useDevice from "@/hooks/useDevice";
import { PROTOCOLS, protocolCurl } from "@/lib/protocols";
import { fmtTime } from "@/lib/format";

const P = PROTOCOLS.ble;

export default function Ble() {
  const { device, loading } = useDevice();
  const reading = device?.telemetry?.ble;
  const devices = (reading?.data?.devices || []).filter((item) => item && item.addr);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-28 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <InstrumentPage
      n={P.n}
      title={P.title}
      subtitle={P.subtitle}
      status={reading ? "SCAN ON FILE" : "NO SCANS"}
      statusTone={reading ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <BleDirectLink device={device} />

          <C5RelayPanel />

          <TelemetryCard
            title="Last scan"
            device={device}
            kind="ble"
            fields={[
              { label: "State", value: (data) => data.state || "—", tone: "primary" },
              { label: "Window", value: (data) => (data.window_ms ? `${Math.round(data.window_ms / 1000)} s` : "—") },
              { label: "Adverts seen", value: (data) => (typeof data.seen === "number" ? String(data.seen) : "—") },
              { label: "Unique addresses", value: (data) => (typeof data.unique === "number" ? String(data.unique) : "—") },
              {
                label: "Strongest",
                value: (data) =>
                  data.strongest
                    ? `${data.strongest.name || data.strongest.addr || "unnamed"} · ${data.strongest.rssi} dBm`
                    : "—",
              },
              { label: "Scan at", value: (data, source) => fmtTime(source?.at) },
            ]}
            emptyHint={P.emptyHint}
            curl={protocolCurl(device?.device_key, "ble", P.curlSample)}
          />

          {devices.length > 0 && (
            <section className="overflow-hidden rounded-md border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <h2 className="label-xs">Advertisements</h2>
                <span className="num text-[10px] text-muted-foreground">{devices.length} kept</span>
              </div>
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/70">
                    {["Address", "Name", "RSSI"].map((head) => (
                      <th key={head} className="label-xs px-3.5 py-1.5 text-left font-normal">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {devices.slice(0, 12).map((item) => (
                    <tr key={item.addr}>
                      <td className="num px-3.5 py-1.5 text-[11px] text-foreground">{item.addr}</td>
                      <td className="px-3.5 py-1.5 text-[11px] text-muted-foreground">{item.name || "—"}</td>
                      <td className="num px-3.5 py-1.5 text-right text-[11px] text-muted-foreground">
                        {typeof item.rssi === "number" ? `${item.rssi} dBm` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <ProtocolCard protocol={P} />
          <C5SketchCard device={device} />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The scan runs on the C5's NimBLE host, not the S3 — that is why the results keep arriving while the
            Cardputer's screen is busy.
          </p>
        </aside>
      </div>
    </InstrumentPage>
  );
}