import React from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import NfcGuardPanel from "@/components/instruments/NfcGuardPanel";
import NfcWritePanel from "@/components/instruments/NfcWritePanel";
import NfcProtocolMatrix from "@/components/nfc/NfcProtocolMatrix";
import NfcFirmwareCard from "@/components/nfc/NfcFirmwareCard";
import ProtocolCard from "@/components/instruments/ProtocolCard";
import TelemetryCard from "@/components/instruments/TelemetryCard";
import { PROTOCOLS, protocolCurl } from "@/lib/protocols";
import { NFC_SAMPLE } from "@/lib/nfc";
import useDevice from "@/hooks/useDevice";
import { fmtTime, isFresh } from "@/lib/format";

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
      subtitle="Full 13.56 MHz bench: ISO14443-A/B, ISO15693, FeliCa, ISO7816-4 APDU, NDEF and card emulation on the ST25R3916."
      status={reading ? "PICC ON FILE" : "NO READS"}
      statusTone={reading ? "up" : "muted"}
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <TelemetryCard
            title="Last operation"
            device={device}
            kind="nfc"
            fields={[
              { label: "Protocol", value: (data) => data.protocol || "—", tone: "primary" },
              { label: "UID", value: (data) => data.uid || "—" },
              { label: "Type", value: (data) => data.type || "—" },
              {
                label: "ATQA / SAK",
                value: (data) => [data.atqa, data.sak].filter(Boolean).join(" / ") || "—",
              },
              {
                label: "Blocks",
                value: (data) => (typeof data.blocks === "number" ? String(data.blocks) : "—"),
              },
              {
                label: "NDEF",
                value: (data) => (data.ndef ? String(data.ndef).slice(0, 160) : "—"),
              },
              { label: "APDU SW", value: (data) => data.apdu_sw || "—" },
              { label: "Operation", value: (data) => data.operation || "—" },
              { label: "Read at", value: (data, source) => fmtTime(source?.at) },
            ]}
            emptyHint="No operation has been posted yet. The reader hands each scan, read or APDU result to the telemetry endpoint, and it lands here."
            curl={protocolCurl(device?.device_key, "nfc", NFC_SAMPLE)}
          />

          <NfcProtocolMatrix />
        </div>

        <aside className="min-w-0 space-y-6">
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
                {reading ? "That operation carried no NDEF text." : "Nothing read yet."}
              </p>
            )}
            <p className="mt-2 border-t border-border/60 pt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Link status: {online ? "device polling" : "no recent ping"}.
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-6">
        <NfcFirmwareCard deviceKey={device?.device_key} />
      </div>
    </InstrumentPage>
  );
}