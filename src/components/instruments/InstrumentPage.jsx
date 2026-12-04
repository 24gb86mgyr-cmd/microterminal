import React from "react";

const TONES = {
  up: "border-up/40 text-up",
  down: "border-down/40 text-down",
  muted: "border-border text-muted-foreground",
};

const DOTS = {
  up: "bg-up",
  down: "bg-down",
  muted: "bg-muted-foreground/60",
};

export default function InstrumentPage({ n, title, subtitle, status, statusTone = "muted", children }) {
  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="label-xs">{n} · INSTRUMENT</div>
            <h1 className="mt-1 font-heading text-[27px] leading-none tracking-tight text-foreground sm:text-[32px]">
              {title}
            </h1>
            <p className="mt-2 font-body text-[12.5px] italic leading-snug text-muted-foreground">{subtitle}</p>
          </div>
          {status && (
            <span
              className={`flex shrink-0 items-center gap-1.5 border px-2 py-1 font-mono text-[9px] tracking-[0.14em] ${TONES[statusTone] || TONES.muted}`}
            >
              <span className={`h-1.5 w-1.5 ${DOTS[statusTone] || DOTS.muted}`} />
              {status}
            </span>
          )}
        </div>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>
      {children}
    </main>
  );
}