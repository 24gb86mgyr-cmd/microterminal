import React, { useCallback, useRef, useState } from "react";
import InstrumentPage from "@/components/instruments/InstrumentPage";
import BridgeRail from "@/components/lab/BridgeRail";
import InstrumentRack from "@/components/lab/InstrumentRack";
import EarthDashboard from "@/components/lab/EarthDashboard";
import BleConnectivityPanel from "@/components/lab/ble/BleConnectivityPanel";
import LoraFlowPanel from "@/components/lab/lora/LoraFlowPanel";
import GnssTrackingPanel from "@/components/lab/gnss/GnssTrackingPanel";
import NfcBenchPanel from "@/components/lab/nfc/NfcBenchPanel";
import CommandTerminal from "@/components/lab/CommandTerminal";
import UsbDock from "@/components/lab/UsbDock";
import SessionLog from "@/components/lab/SessionLog";
import useDevice from "@/hooks/useDevice";
import useBridgeHistory from "@/hooks/useBridgeHistory";
import useLabRunner from "@/hooks/useLabRunner";
import useSerialPort from "@/hooks/useSerialPort";
import { LAB_VERSION } from "@/lib/lab";

export default function Lab() {
  const { device, loading } = useDevice();
  const serial = useSerialPort();
  const { samples, check, checking } = useBridgeHistory(device);
  const [session, setSession] = useState([]);
  const nextSession = useRef(1);

  const onSession = useCallback((text) => {
    setSession((prev) =>
      [{ id: nextSession.current++, at: Date.now(), text, failed: text === "Request failed" }, ...prev].slice(0, 40)
    );
  }, []);

  const { entries, run, busy, clear } = useLabRunner({ device, serial, samples, onSession });

  if (loading) {
    return (
      <div className="lab-dark min-h-screen">
        <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
          <div className="h-6 w-48 animate-pulse rounded-sm bg-secondary" />
          <div className="mt-6 h-72 animate-pulse rounded-md border border-border bg-card" />
        </main>
      </div>
    );
  }

  return (
    <div className="lab-dark min-h-screen">
      <InstrumentPage
        n="00"
        title="Night Heron Lab"
        subtitle="Build, explore and validate instruments before deploying to embedded hardware. One terminal, one command contract."
        status={`LAB ${LAB_VERSION}`}
        statusTone="up"
      >
        <div className="space-y-6">
          <BridgeRail device={device} />

          <EarthDashboard />

          <InstrumentRack
            device={device}
            serialConnected={serial.connected}
            samples={samples}
            checking={checking}
            onCheck={check}
          />

          <NfcBenchPanel device={device} serial={serial} />

          <BleConnectivityPanel device={device} />

          <LoraFlowPanel device={device} />

          <GnssTrackingPanel device={device} />

          <div className="grid min-w-0 gap-6 lg:grid-cols-[1.6fr_1fr]">
            <CommandTerminal entries={entries} run={run} busy={busy} clear={clear} />
            <div className="min-w-0 space-y-6">
              <UsbDock serial={serial} />
              <SessionLog entries={session} />
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            C5 replies reach this console two ways: relayed through the S3 over USB, or as the last reading the firmware
            posted to the telemetry endpoint — a browser cannot open a TCP socket to 10.0.0.92:2323 directly. Bridge
            samples are recorded in this browser only, one heartbeat every 15 seconds while the Lab is open.
          </p>
        </div>
      </InstrumentPage>
    </div>
  );
}