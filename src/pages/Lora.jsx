import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import ProtocolCard from "@/components/instruments/ProtocolCard";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { PROTOCOLS, protocolCurl } from "@/lib/protocols";
import { fmtTime } from "@/lib/format";

const P = PROTOCOLS.lora;

export default function Lora() {
  const { device, loading } = useDevice();
  const reading = device?.telemetry?.lora;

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
      status={reading ? "PACKET ON FILE" : "NO PACKETS"}
      statusTone={reading ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <TelemetryCard
            title="Last packet"
            device={device}
            kind="lora"
            fields={[
              { label: "State", value: (data) => data.state || "—", tone: "primary" },
              {
                label: "Radio",
                value: (data) =>
                  [
                    typeof data.freq_mhz === "number" ? `${data.freq_mhz} MHz` : null,
                    data.sf ? `SF${data.sf}` : null,
                    data.bw_khz ? `BW${data.bw_khz}` : null,
                    data.cr ? `CR4/${data.cr}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—",
              },
              {
                label: "RSSI / SNR",
                value: (data) =>
                  [
                    typeof data.rssi === "number" ? `${data.rssi} dBm` : null,
                    typeof data.snr === "number" ? `${data.snr} dB` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—",
              },
              { label: "Length", value: (data) => (typeof data.len === "number" ? `${data.len} B` : "—") },
              {
                label: "Payload",
                value: (data) => (data.payload ? String(data.payload).slice(0, 120) : "—"),
              },
              { label: "Window", value: (data) => (data.window_s ? `${data.window_s} s` : "—") },
              { label: "Received", value: (data, source) => fmtTime(source?.at) },
            ]}
            emptyHint={P.emptyHint}
            curl={protocolCurl(device?.device_key, "lora", P.curlSample)}
          />
        </div>

        <aside className="space-y-6">
          <ProtocolCard protocol={P} />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The SX1262 hangs off the S3, so a receive window keeps the Cardputer awake. Start it from the Lab and read
            the summary here once it closes.
          </p>
        </aside>
      </div>
    </InstrumentPage>
  );
}