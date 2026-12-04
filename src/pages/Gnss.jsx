import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import ProtocolCard from "@/components/instruments/ProtocolCard";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { PROTOCOLS, protocolCurl } from "@/lib/protocols";
import { fmtTime } from "@/lib/format";

const P = PROTOCOLS.gnss;

function position(data) {
  if (typeof data.lat !== "number" || typeof data.lon !== "number") return "—";
  return `${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}`;
}

export default function Gnss() {
  const { device, loading } = useDevice();
  const reading = device?.telemetry?.gnss;
  const data = reading?.data || {};
  const hasFix = typeof data.lat === "number" && typeof data.lon === "number";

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
      status={hasFix ? `${data.fix || "FIX"} · ${data.sats ?? "—"} SATS` : "NO FIX"}
      statusTone={hasFix ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <TelemetryCard
            title="Last solution"
            device={device}
            kind="gnss"
            fields={[
              { label: "Fix", value: (row) => row.fix || row.state || "—", tone: "primary" },
              { label: "Satellites", value: (row) => (typeof row.sats === "number" ? String(row.sats) : "—") },
              { label: "Position", value: (row) => position(row) },
              {
                label: "Altitude",
                value: (row) => (typeof row.alt_m === "number" ? `${row.alt_m.toFixed(1)} m` : "—"),
              },
              { label: "HDOP", value: (row) => (typeof row.hdop === "number" ? row.hdop.toFixed(1) : "—") },
              {
                label: "Speed",
                value: (row) => (typeof row.speed_kn === "number" ? `${row.speed_kn.toFixed(1)} kn` : "—"),
              },
              { label: "Receiver UTC", value: (row) => row.utc || "—" },
              { label: "Probe at", value: (row, source) => fmtTime(source?.at) },
            ]}
            emptyHint={P.emptyHint}
            curl={protocolCurl(device?.device_key, "gnss", P.curlSample)}
          />

          {hasFix && (
            <a
              href={`https://www.openstreetmap.org/?mlat=${data.lat}&mlon=${data.lon}#map=13/${data.lat}/${data.lon}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1.5 text-[10px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              OPEN POSITION ON A MAP
            </a>
          )}
        </div>

        <aside className="space-y-6">
          <ProtocolCard protocol={P} />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The timestamp here is the receiver's own UTC, not this browser's clock. Compare the two on the Chronos
            instrument if a fix looks wrong.
          </p>
        </aside>
      </div>
    </InstrumentPage>
  );
}