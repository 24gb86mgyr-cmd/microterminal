import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import NfcGuardPanel from "@/components/instruments/NfcGuardPanel";
import NfcWritePanel from "@/components/instruments/NfcWritePanel";
import ProtocolCard from "@/components/instruments/ProtocolCard";
import { PROTOCOLS } from "@/lib/protocols";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import useDevice from "@/hooks/useDevice";
import { fmtTime, isFresh } from "@/lib/format";
import { telemetryCurl } from "@/lib/instruments";

export default function Nfc() {
  const { device, loading } = useDevice();
  const reading = device?.telemetry?.nfc;
  const online = isFresh(device?.last_seen, 90);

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
      n="04"
      title="NFC"
      subtitle="The last tag the reader saw: UID, tag family and whatever NDEF payload it carried."
      status={reading ? "TAG ON FILE" : "NO READS"}
      statusTone={reading ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <TelemetryCard
            title="Last tag"
            device={device}
            kind="nfc"
            fields={[
              {
                label: "UID",
                value: (data) => data.uid || "—",
                tone: "primary",
              },
              { label: "Family", value: (data) => data.type || "—" },
              {
                label: "NDEF",
                value: (data) => (data.ndef ? String(data.ndef).slice(0, 160) : "—"),
              },
              {
                label: "Reads",
                value: (data) => (typeof data.reads === "number" ? String(data.reads) : "—"),
              },
              { label: "Read at", value: (data, source) => fmtTime(source?.at) },
              { label: "Operation", value: (data) => data.operation || "—" },
            ]}
            emptyHint="No tag has been posted yet. The reader hands its last scan to the telemetry endpoint, and the UID and payload land here."
            curl={telemetryCurl(device?.device_key, "nfc", {
              uid: "04:A2:19:5C:81:00:00",
              type: "NTAG213",
              ndef: "nightheron://tape/NVDA",
              reads: 3,
            })}
          />

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Only the latest scan is kept on the device record — the reader is the history, not the dashboard. Link
            status: {online ? "device polling" : "no recent ping"}.
          </p>
        </div>

        <aside className="space-y-6">
          <NfcGuardPanel health={device?.telemetry?.health} reading={reading} />

          <NfcWritePanel health={device?.telemetry?.health} />

          <ProtocolCard protocol={PROTOCOLS.nfc} />

          <div className="rounded-md border border-border bg-card px-3.5 py-3">
            <div className="label-xs">Payload</div>
            {reading?.data?.ndef ? (
              <p className="num mt-2 break-words text-[12px] leading-relaxed text-foreground">
                {String(reading.data.ndef).slice(0, 400)}
              </p>
            ) : (
              <p className="mt-2 text-[12px] text-muted-foreground">
                {reading ? "That tag carried no NDEF text." : "Nothing read yet."}
              </p>
            )}
          </div>
        </aside>
      </div>
    </InstrumentPage>
  );
}