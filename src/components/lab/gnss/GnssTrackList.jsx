import React from "react";
import { fmtTime } from "@/lib/format";

export default function GnssTrackList({ rows }) {
  return (
    <div className="mt-2 overflow-hidden rounded-sm border border-border">
      <div className="flex items-center justify-between border-b border-border bg-secondary px-2 py-1">
        <span className="label-xs">Track log</span>
        <span className="label-xs">{rows.length} fixes</span>
      </div>

      {rows.length === 0 ? (
        <p className="px-2 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
          No solution recorded in this browser yet.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.at} className="grid grid-cols-[1fr_auto] items-center gap-2 px-2 py-1.5">
              <div className="min-w-0">
                <div className="num truncate text-[11px] text-foreground">
                  {row.lat.toFixed(5)}, {row.lon.toFixed(5)}
                </div>
                <div className="label-xs mt-0.5 truncate">
                  {row.fix} · {row.sats === null ? "—" : `${row.sats} sats`} · HDOP{" "}
                  {row.hdop === null ? "—" : row.hdop.toFixed(1)}
                  {row.alt_m === null ? "" : ` · ${row.alt_m.toFixed(0)} m`}
                </div>
              </div>
              <span className="num shrink-0 text-[9.5px] text-muted-foreground">{fmtTime(row.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}