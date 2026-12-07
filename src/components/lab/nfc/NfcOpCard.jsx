import React from "react";

export const BTN =
  "flex items-center justify-center gap-1 rounded-sm border border-border bg-card px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40";

export const FIELD =
  "num h-7 rounded-sm border border-border bg-card px-2 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none";

export default function NfcOpCard({ title, hint, children }) {
  return (
    <div className="min-w-0 rounded-sm border border-border bg-secondary/50 p-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="label-xs">{title}</span>
        {hint && (
          <span className="truncate font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted-foreground">{hint}</span>
        )}
      </div>
      <div className="mt-1.5 space-y-1.5">{children}</div>
    </div>
  );
}