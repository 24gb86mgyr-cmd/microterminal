import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import Readout from "@/components/instruments/Readout";
import { fmtTime } from "@/lib/format";

// Latest reading the firmware posted for one instrument, or the command to send one.
export default function TelemetryCard({ title, device, kind, fields, emptyHint, curl }) {
  const reading = device?.telemetry?.[kind];
  const data = reading?.data || {};
  const rows = fields.map((field) => ({
    label: field.label,
    value: field.value(data, reading),
    tone: field.tone,
  }));

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">{title}</h2>
        <span className="num text-[10px] text-muted-foreground">
          {reading ? `AT ${fmtTime(reading.at)}` : "NO DATA"}
        </span>
      </div>

      {reading ? (
        <>
          <Readout rows={rows} />
          <details className="border-t border-border/70 px-3.5 py-2">
            <summary className="cursor-pointer font-mono text-[10px] tracking-[0.12em] text-muted-foreground hover:text-primary">
              RAW PAYLOAD
            </summary>
            <pre className="mt-2 overflow-x-auto num text-[10px] leading-relaxed text-muted-foreground">
              {JSON.stringify(data, null, 2)}
            </pre>
          </details>
        </>
      ) : (
        <div className="space-y-3 px-3.5 py-4">
          <p className="text-[12px] leading-relaxed text-muted-foreground">{emptyHint}</p>
          <CodeBlock code={curl} label="Copy command" />
        </div>
      )}
    </section>
  );
}