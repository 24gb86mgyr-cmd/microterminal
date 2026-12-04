import React from "react";

const TONES = {
  up: "text-up",
  down: "text-down",
  primary: "text-primary",
};

export default function Readout({ rows }) {
  return (
    <div className="divide-y divide-border/70">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4 px-3.5 py-2">
          <span className="text-[11px] text-muted-foreground">{row.label}</span>
          <span className={`num min-w-0 break-words text-right text-[12px] ${TONES[row.tone] || "text-foreground"}`}>
            {row.value === null || row.value === undefined || row.value === "" ? "—" : row.value}
          </span>
        </div>
      ))}
    </div>
  );
}