import React, { useMemo } from "react";
import { Cpu, Download } from "lucide-react";
import CodeBlock from "@/components/device/CodeBlock";
import { buildNfcSketch, NFC_DEPS } from "@/lib/nfcFirmware";

// The bench firmware itself: the whole protocol stack, generated with this
// desk's device key and telemetry endpoint baked in.
export default function NfcFirmwareCard({ deviceKey }) {
  const sketch = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return buildNfcSketch({
      deskUrl: origin ? `${origin}/functions/deviceTelemetry` : "",
      deviceKey: deviceKey || "",
    });
  }, [deviceKey]);

  return (
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand flex items-center gap-1.5">
          <Cpu className="h-3 w-3 text-primary/80" /> Bench firmware
        </h2>
        <span className="num flex items-center gap-1 text-[10px] text-muted-foreground">
          <Download className="h-3 w-3" /> nightheron-nfc.ino
        </span>
      </div>

      <div className="space-y-3 px-3.5 py-3">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          One sketch implements the matrix: ISO14443-A/B, ISO15693, FeliCa, ISO7816-4 APDU over
          ISO-DEP, NDEF Type 2/5 and NFC-A/NFC-F emulation, on the M5Unit NFC over Grove Port A.
          Your device key and the telemetry endpoint are already in it. Writes and emulation are
          armed on the device panel — BtnA, one operation per 30 second hold.
        </p>

        <div>
          <div className="label-xs mb-1.5">Library pins</div>
          <CodeBlock code={NFC_DEPS} label="Copy library pins" filename="platformio-nfc.ini" />
        </div>

        <div>
          <div className="label-xs mb-1.5">Sketch</div>
          <CodeBlock code={sketch} label="Copy NFC sketch" filename="nightheron-nfc.ino" />
        </div>

        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          NFC-DEP (ISO/IEC 18092) is a chip capability the host stack does not expose, so NFC P2P
          reports it instead of opening a link. NDEF decode covers Type 2 and Type 5; Type 3/4 go
          through NFC APDU.
        </p>
      </div>
    </section>
  );
}