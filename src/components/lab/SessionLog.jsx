import React from "react";
import { fmtTime } from "@/lib/format";

export default function SessionLog({ entries }) {
  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Session log</h2>
        <span className="num text-[10px] text-muted-foreground">VOLATILE SESSION</span>
      </div>

      <div className="max-h-64 divide-y divide-border/70 overflow-auto">
        {entries.length === 0 && (
          <p className="px-3.5 py-3 text-[11px] text-muted-foreground">No activity yet.</p>
        )}
        {entries.map((entry) => (
          <div key={entry.id} className="flex items-baseline justify-between gap-3 px-3.5 py-1.5">
            <span className="num shrink-0 text-[10px] text-muted-foreground">{fmtTime(entry.at)}</span>
            <span className={`num min-w-0 break-words text-right text-[10px] ${entry.failed ? "text-down" : "text-foreground"}`}>
              {entry.text}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}