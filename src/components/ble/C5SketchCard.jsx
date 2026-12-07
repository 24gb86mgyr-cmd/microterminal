import React, { useMemo } from "react";
import { Cpu } from "lucide-react";
import CodeBlock from "@/components/device/CodeBlock";
import { buildC5Firmware, C5_SKETCH_NAME } from "@/lib/c5Firmware";

// The C5's own sketch, generated from this device record: its Wi-Fi, the app
// address and the key. It is the server the Cardputer relays through.
export default function C5SketchCard({ device }) {
  const code = useMemo(
    () =>
      buildC5Firmware({
        deviceKey: device?.device_key,
        ssid: device?.wifi_ssid,
        pass: device?.wifi_pass,
        baseUrl: typeof window !== "undefined" ? window.location.origin : "",
        refreshSeconds: device?.refresh_seconds,
      }),
    [device]
  );

  const missing = [];
  if (!device?.device_key) missing.push("device key");
  if (!device?.wifi_ssid) missing.push("Wi-Fi SSID");

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs flex items-center gap-1.5">
          <Cpu className="h-3 w-3 text-primary" /> C5 server sketch
        </h2>
        <span className={`num text-[10px] ${missing.length ? "text-alert" : "text-up"}`}>
          {missing.length ? `NEEDS ${missing.join(" · ").toUpperCase()}` : "PROVISIONED"}
        </span>
      </div>

      <div className="space-y-2 p-3.5">
        <CodeBlock code={code} filename={C5_SKETCH_NAME} />

        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Flash this on the ESP32-C5 at{" "}
          <span className="num text-foreground">{device?.host || "10.0.0.92"}</span> — it holds Wi-Fi, relays the S3's
          POSTs over UART and advertises <span className="num text-foreground">NH-C5</span>. Build it as its own project:
          the ESP32-C5 needs an Arduino core that ships C5 support.
        </p>

        {missing.length > 0 && (
          <p className="border-l-2 border-alert/50 bg-alert/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-alert">
            Save {missing.join(" and ")} on the device page first, or the sketch ships placeholders.
          </p>
        )}

        <p className="text-[9.5px] leading-relaxed text-muted-foreground">
          The file carries the Wi-Fi password and the device key in clear — treat it like a credential, and re-export
          after rotating either.
        </p>
      </div>
    </section>
  );
}