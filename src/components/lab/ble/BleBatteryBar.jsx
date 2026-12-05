import React from "react";

// A battery level as a thin bar plus its percentage. Unknown levels print a dash.
export default function BleBatteryBar({ level }) {
  if (level === null) {
    return <span className="num text-[10px] text-muted-foreground">—</span>;
  }

  const tone = level <= 20 ? "bg-down" : level <= 50 ? "bg-primary" : "bg-up";

  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${level}%` }} />
      </div>
      <span className={`num text-[10px] ${level <= 20 ? "text-down" : "text-foreground"}`}>{level}%</span>
    </div>
  );
}