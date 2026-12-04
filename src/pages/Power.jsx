import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { isFresh } from "@/lib/format";
import { telemetryCurl } from "@/lib/instruments";

export default function Power() {
  const { device, loading } = useDevice();
  const reading = device?.telemetry?.power;
  const battery = reading?.data?.battery_pct;
  const online = isFresh(device?.last_seen, 90);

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
      n="06"
      title="Power"
      subtitle="Battery, rail voltage and draw as the firmware last measured them — one reading per post."
      status={reading ? "REPORTING" : "NO DATA"}
      statusTone={reading ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <TelemetryCard
            title="Battery reading"
            device={device}
            kind="power"
            fields={[
              {
                label: "Charge",
                value: (data) => (typeof data.battery_pct === "number" ? `${data.battery_pct} %` : "—"),
                tone: typeof battery === "number" ? (battery <= 20 ? "down" : "up") : undefined,
              },
              { label: "Rail voltage", value: (data) => (typeof data.voltage_v === "number" ? `${data.voltage_v} V` : "—") },
              { label: "Draw", value: (data) => (typeof data.current_ma === "number" ? `${data.current_ma} mA` : "—") },
              {
                label: "Charging",
                value: (data) => (typeof data.charging === "boolean" ? (data.charging ? "Yes" : "No") : "—"),
                tone: "primary",
              },
              { label: "Board temp", value: (data) => (typeof data.temp_c === "number" ? `${data.temp_c} °C` : "—") },
              {
                label: "Runtime estimate",
                value: (data) => {
                  const capacity = Number(data.capacity_mah);
                  const current = Number(data.current_ma);
                  if (!capacity || !current || current <= 0) return "—";
                  const remaining = Number.isFinite(Number(data.battery_pct)) ? Number(data.battery_pct) / 100 : 1;
                  return `${((capacity * remaining) / current).toFixed(1)} h`;
                },
              },
            ]}
            emptyHint="No battery reading yet. Post one from the firmware — or from a shell with the command below — and the rail values appear here."
            curl={telemetryCurl(device?.device_key, "power", {
              battery_pct: 82,
              voltage_v: 3.94,
              current_ma: 148,
              charging: false,
              temp_c: 31,
              capacity_mah: 1400,
            })}
          />

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The runtime estimate only appears when the reading carries a pack capacity, and it is a straight
            capacity × charge ÷ draw figure — not a fuel gauge. Link status: {online ? "device polling" : "no recent ping"}.
          </p>
        </div>

        <aside className="space-y-6">
          <div className="rounded-md border border-border bg-card px-3.5 py-3">
            <div className="label-xs">Pack</div>
            <div className="num mt-1 text-[17px] text-foreground">
              {typeof battery === "number" ? `${battery} %` : "—"}
            </div>
            <div className="mt-2 h-2 w-full border border-border bg-background">
              <div
                className={`h-full ${typeof battery === "number" && battery <= 20 ? "bg-down" : "bg-up"}`}
                style={{ width: `${Math.min(100, Math.max(0, Number(battery) || 0))}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {typeof battery === "number" ? "As last reported by the board." : "Waiting on the first reading."}
            </p>
          </div>
        </aside>
      </div>
    </InstrumentPage>
  );
}