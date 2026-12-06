import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import { SA_KEYS, SA_VERSION, KEY_MAP_NOTE } from "@/lib/saConsole";
import { buildSaFirmware } from "@/lib/saFirmware";

export default function ShellFirmwareCard({ device }) {
  const sketch = buildSaFirmware({
    deviceKey: device?.device_key,
    refreshSeconds: device?.refresh_seconds || 15,
  });

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Unified firmware · {SA_VERSION}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          One sketch for the desk and the board: the tape the web tape scrolls, the 25-mode console, the Night Heron
          bridge and one status verb per protocol. The C5 link opens in setup and is never closed, so a mode change
          cannot drop the relay.
        </p>
      </div>

      <div className="space-y-2 px-3.5 py-3">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border">
          {SA_KEYS.map(({ key, cardputer, action }) => (
            <div key={key} className="bg-card px-2 py-1.5">
              <div className="num text-[10px] text-foreground">
                {key} <span className="text-muted-foreground">· {cardputer}</span>
              </div>
              <div className="text-[9.5px] text-muted-foreground">{action}</div>
            </div>
          ))}
        </div>
        <p className="text-[10.5px] leading-relaxed text-muted-foreground">{KEY_MAP_NOTE}</p>

        <details className="rounded-sm border border-border">
          <summary className="cursor-pointer px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
            nightheron-unified.ino · {sketch.length.toLocaleString("en-US")} bytes
          </summary>
          <div className="border-t border-border p-2">
            <CodeBlock code={sketch} filename="nightheron-unified.ino" label="Copy sketch" />
          </div>
        </details>
      </div>
    </section>
  );
}